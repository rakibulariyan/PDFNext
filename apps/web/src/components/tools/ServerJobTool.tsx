"use client";

import React, { useState, useEffect, useRef } from "react";
import {
  FileText,
  Download,
  Loader2,
  CheckCircle2,
  AlertCircle,
  HardDriveDownload,
  Trash2,
  Lock,
  Unlock,
  Sliders,
  Shield,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { Dropzone } from "./Dropzone";
import { formatBytes } from "@/lib/utils";
import { ProcessingResultScreen } from "./ProcessingResultScreen";

interface ServerJobToolProps {
  toolSlug: string;
  toolName: string;
  maxSizeMB: number;
}

export function ServerJobTool({
  toolSlug,
  toolName,
  maxSizeMB,
}: ServerJobToolProps) {
  const [file, setFile] = useState<File | null>(null);
  const [password, setPassword] = useState("");
  const [compressionLevel, setCompressionLevel] = useState<"screen" | "ebook" | "prepress">("ebook");

  const [jobId, setJobId] = useState<string | null>(null);
  const [jobStatus, setJobStatus] = useState<string | null>(null);
  const [progress, setProgress] = useState(0);
  const [statusMessage, setStatusMessage] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [hasDownload, setHasDownload] = useState(false);
  const [downloadFileName, setDownloadFileName] = useState("");

  const pollIntervalRef = useRef<NodeJS.Timeout | null>(null);

  const cleanupPolling = () => {
    if (pollIntervalRef.current) {
      clearInterval(pollIntervalRef.current);
      pollIntervalRef.current = null;
    }
  };

  useEffect(() => {
    return () => cleanupPolling();
  }, []);

  const handleFileSelected = (files: File[]) => {
    if (files.length === 0) return;
    setFile(files[0]);
    setErrorMessage(null);
    setJobId(null);
    setJobStatus(null);
    setHasDownload(false);
    setProgress(0);
  };

  const startJob = async () => {
    if (!file) return;

    if (toolSlug === "protect-pdf" && !password.trim()) {
      setErrorMessage("Please specify a secure password to encrypt this document.");
      return;
    }

    if (toolSlug === "unlock-pdf" && !password.trim()) {
      setErrorMessage("Please enter the document password to decrypt it.");
      return;
    }

    setIsProcessing(true);
    setProgress(15);
    setStatusMessage("Connecting to guest session and streaming file to private storage...");
    setErrorMessage(null);

    const apiUrl = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000/api/v1";

    try {
      // 1. Upload File
      const formData = new FormData();
      formData.append("file", file);

      const uploadRes = await fetch(`${apiUrl}/uploads`, {
        method: "POST",
        body: formData,
        credentials: "include",
      });

      if (!uploadRes.ok) {
        const errData = await uploadRes.json().catch(() => ({}));
        throw new Error(errData?.detail?.error?.message || "Failed to upload file to processing storage.");
      }

      const uploadData = await uploadRes.json();
      setProgress(40);
      setStatusMessage("Enqueuing job to background worker...");

      // 2. Create Job
      const jobRes = await fetch(`${apiUrl}/jobs`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          tool_slug: toolSlug,
          storage_path: uploadData.storage_path,
          original_name: file.name,
          size_bytes: uploadData.size_bytes,
        }),
      });

      if (!jobRes.ok) {
        const errData = await jobRes.json().catch(() => ({}));
        throw new Error(errData?.detail?.error?.message || "Failed to create processing job.");
      }

      const jobData = await jobRes.json();
      setJobId(jobData.job_id);
      setProgress(60);
      setStatusMessage("Job queued. Worker is processing...");

      // 3. Start Polling
      pollIntervalRef.current = setInterval(async () => {
        try {
          const statusRes = await fetch(`${apiUrl}/jobs/${jobData.job_id}`, {
            credentials: "include",
          });
          if (statusRes.ok) {
            const data = await statusRes.json();
            setJobStatus(data.status);
            setProgress(data.progress || 80);

            if (data.status === "completed") {
              cleanupPolling();
              setIsProcessing(false);
              setProgress(100);
              setStatusMessage("Processing complete!");
              setHasDownload(true);
            } else if (data.status === "failed") {
              cleanupPolling();
              setIsProcessing(false);
              setErrorMessage(`Processing failed: ${data.error_code || "Unknown error"}.`);
            }
          }
        } catch {
          // Keep polling until timeout or completion
        }
      }, 1000);
    } catch (err: unknown) {
      cleanupPolling();
      setIsProcessing(false);
      const msg = err instanceof Error ? err.message : "Server error occurred.";
      setErrorMessage(msg);
    }
  };

  const handleImmediateDelete = async () => {
    if (!jobId) return;
    const apiUrl = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000/api/v1";
    try {
      await fetch(`${apiUrl}/jobs/${jobId}`, {
        method: "DELETE",
        credentials: "include",
      });
      resetAll();
    } catch {
      resetAll();
    }
  };

  const resetAll = () => {
    cleanupPolling();
    setFile(null);
    setPassword("");
    setJobId(null);
    setJobStatus(null);
    setHasDownload(false);
    setDownloadFileName("");
    setIsProcessing(false);
    setErrorMessage(null);
    setProgress(0);
  };

  const downloadUrl = jobId
    ? `${process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000/api/v1"}/jobs/${jobId}/download`
    : null;

  if (hasDownload && downloadUrl && file) {
    const defaultOutputName = downloadFileName || (
      toolSlug === "compress-pdf"
        ? file.name.replace(/\.pdf$/i, "_compressed.pdf")
        : toolSlug === "protect-pdf"
        ? file.name.replace(/\.pdf$/i, "_protected.pdf")
        : file.name.replace(/\.pdf$/i, "_unlocked.pdf")
    );

    return (
      <ProcessingResultScreen
        title={`${toolName} Completed`}
        statusDescription={`Your document has been processed by our secure bounded server worker.`}
        downloadUrl={downloadUrl}
        downloadFileName={defaultOutputName}
        originalFileName={file.name}
        fileSize={file.size}
        isServerProcessed={true}
        toolSlug={toolSlug}
        onUpdateDownloadFileName={setDownloadFileName}
        onStartOver={resetAll}
        onContinueEditing={() => setHasDownload(false)}
        secondaryActions={
          <Button
            variant="outline"
            size="lg"
            onClick={handleImmediateDelete}
            className="h-11 px-4 text-xs font-medium gap-1.5 rounded-xl border-rose-300 dark:border-rose-900/50 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/20"
            title="Immediately wipe file from server"
          >
            <Trash2 className="size-4" />
            <span>Purge from Server</span>
          </Button>
        }
      />
    );
  }

  return (
    <div className="w-full max-w-4xl mx-auto flex flex-col gap-6">
      {!file ? (
        <Dropzone
          accept="application/pdf"
          multiple={false}
          maxFiles={1}
          maxSizeMB={maxSizeMB}
          onFilesSelected={handleFileSelected}
        />
      ) : (
        <Card className="border shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between pb-3">
            <div className="flex items-center gap-2">
              <CardTitle className="text-base font-semibold">
                {toolName}
              </CardTitle>
              <Badge variant="outline" className="text-xs text-primary border-primary/30">
                Server Engine • 60m Auto-Clean
              </Badge>
            </div>
            <Button
              variant="ghost"
              size="sm"
              onClick={resetAll}
              disabled={isProcessing}
              className="text-xs text-muted-foreground hover:text-foreground"
            >
              Choose Different File
            </Button>
          </CardHeader>

          <CardContent className="flex flex-col gap-5">
            {/* File info */}
            <div className="flex items-center justify-between p-3.5 rounded-lg border bg-muted/20">
              <div className="flex items-center gap-3 min-w-0">
                <FileText className="size-5 text-primary shrink-0" />
                <div className="flex flex-col min-w-0">
                  <span className="truncate font-semibold text-foreground text-sm">
                    {file.name}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {formatBytes(file.size)}
                  </span>
                </div>
              </div>

              {hasDownload && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={handleImmediateDelete}
                  className="text-xs h-7 text-destructive hover:bg-destructive/10"
                >
                  <Trash2 className="size-3.5 mr-1" />
                  Delete now
                </Button>
              )}
            </div>

            {/* Tool-specific configuration */}
            {toolSlug === "compress-pdf" && (
              <div className="flex flex-col gap-2 p-3.5 rounded-lg border border-border/70 bg-secondary/30">
                <Label htmlFor="comp-level" className="text-xs font-semibold text-foreground">
                  Compression preset
                </Label>
                <select
                  id="comp-level"
                  value={compressionLevel}
                  onChange={(e) => setCompressionLevel(e.target.value as any)}
                  disabled={isProcessing || hasDownload}
                  className="flex h-8 rounded-md border border-input bg-background px-3 py-1 text-xs shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:w-64"
                >
                  <option value="ebook">Standard balanced (150 DPI)</option>
                  <option value="screen">Maximum compression (72 DPI)</option>
                  <option value="prepress">High quality print (300 DPI)</option>
                </select>
                <p className="text-[11px] text-muted-foreground">
                  Stream-compressed on bounded backend worker.
                </p>
              </div>
            )}

            {(toolSlug === "protect-pdf" || toolSlug === "unlock-pdf") && (
              <div className="flex flex-col gap-2 p-3.5 rounded-lg border border-border/70 bg-secondary/30">
                <Label htmlFor="doc-pass" className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                  {toolSlug === "protect-pdf" ? (
                    <>
                      <Lock className="size-3.5 text-primary" />
                      Set document password
                    </>
                  ) : (
                    <>
                      <Unlock className="size-3.5 text-primary" />
                      Enter document password
                    </>
                  )}
                </Label>
                <Input
                  id="doc-pass"
                  type="password"
                  placeholder="Enter password..."
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  disabled={isProcessing || hasDownload}
                  className="h-8 text-xs sm:w-80"
                />
                <p className="text-[11px] text-muted-foreground">
                  {toolSlug === "protect-pdf"
                    ? "Secured with standard 128/256-bit AES encryption."
                    : "Removes security password restrictions when owner authorization is provided."}
                </p>
              </div>
            )}

            {/* Error Display */}
            {errorMessage && (
              <div className="flex items-center gap-2 p-3 text-xs text-destructive bg-destructive/10 rounded-md border border-destructive/20">
                <AlertCircle className="size-4 shrink-0" />
                <span>{errorMessage}</span>
              </div>
            )}

            {/* Progress */}
            {isProcessing && (
              <div className="flex flex-col gap-2">
                <div className="flex justify-between text-xs text-muted-foreground">
                  <span className="font-mono text-[11px]">{statusMessage}</span>
                  <span className="font-medium tabular-nums">{progress}%</span>
                </div>
                <Progress value={progress} />
              </div>
            )}

            {/* Actions */}
            <div className="pt-2 flex flex-col sm:flex-row items-center justify-between gap-3 border-t">
              <span className="text-xs text-muted-foreground flex items-center gap-1.5">
                <Shield className="size-3.5 text-success" />
                Files are kept private and deleted automatically within 60 minutes.
              </span>

              <div className="flex items-center gap-2 w-full sm:w-auto">
                {hasDownload && downloadUrl ? (
                  <Button
                    size="default"
                    className="w-full sm:w-auto h-9 text-xs font-medium"
                    asChild
                  >
                    <a href={downloadUrl} download>
                      <Download className="size-3.5 mr-1.5" />
                      Download result
                    </a>
                  </Button>
                ) : (
                  <Button
                    size="default"
                    onClick={startJob}
                    disabled={isProcessing}
                    className="w-full sm:w-auto h-9 text-xs font-medium"
                  >
                    {isProcessing ? (
                      <>
                        <Loader2 className="size-3.5 mr-1.5 animate-spin" />
                        Processing...
                      </>
                    ) : (
                      <>
                        <HardDriveDownload className="size-3.5 mr-1.5" />
                        Start {toolName}
                      </>
                    )}
                  </Button>
                )}
              </div>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
