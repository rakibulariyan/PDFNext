"use client";

import React, { useRef, useState } from "react";
import {
  FileText,
  Download,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Plus,
  Trash2,
  RefreshCw,
  Archive,
  Shield,
  Presentation,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Dropzone } from "./Dropzone";
import { ProcessingResultScreen } from "./ProcessingResultScreen";
import { cn, formatBytes } from "@/lib/utils";

type FileStage =
  | "Waiting"
  | "Uploading"
  | "Analyzing"
  | "Converting"
  | "Validating"
  | "Completed"
  | "Failed";

interface BatchItem {
  id: string;
  file: File;
  outputName: string;
  stage: FileStage;
  progress: number;
  jobId?: string;
  downloadUrl?: string;
  error?: string;
}

export interface BatchServerConversionToolProps {
  toolSlug: "powerpoint-to-pdf" | "pdf-to-powerpoint";
  toolName: string;
  accept: string;
  allowedExtensions: string[];
  outputExtension: ".pdf" | ".pptx";
  maxFiles?: number;
  maxSizeMB?: number;
}

function mapStage(progress: number): FileStage {
  if (progress < 30) return "Analyzing";
  if (progress < 85) return "Converting";
  if (progress < 100) return "Validating";
  return "Completed";
}

export function BatchServerConversionTool({
  toolSlug,
  toolName,
  accept,
  allowedExtensions,
  outputExtension,
  maxFiles = 20,
  maxSizeMB = 40,
}: BatchServerConversionToolProps) {
  const [items, setItems] = useState<BatchItem[]>([]);
  const [pptMode, setPptMode] = useState<"editable" | "visual">("editable");
  const [isProcessingBatch, setIsProcessingBatch] = useState(false);
  const [isDownloadingZip, setIsDownloadingZip] = useState(false);
  const [showResultScreen, setShowResultScreen] = useState(false);
  const [singleResultFileName, setSingleResultFileName] = useState("");
  const [validationNotice, setValidationNotice] = useState<string | null>(null);
  const [isWorkspaceDragOver, setIsWorkspaceDragOver] = useState(false);

  const addMoreInputRef = useRef<HTMLInputElement>(null);
  const apiUrl = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000/api/v1";
  const outputLabel = outputExtension.replace(".", "").toUpperCase();

  const addFiles = (incoming: File[]) => {
    setValidationNotice(null);
    const maxBytes = maxSizeMB * 1024 * 1024;
    const errors: string[] = [];
    let dupCount = 0;

    setItems((prev) => {
      const existingKeys = new Set(
        prev.map((p) => `${p.file.name}::${p.file.size}::${p.file.lastModified}`)
      );
      const next = [...prev];

      for (const file of incoming) {
        if (next.length >= maxFiles) {
          errors.push(`Maximum ${maxFiles} files allowed per batch.`);
          break;
        }
        const lower = file.name.toLowerCase();
        if (!allowedExtensions.some((ext) => lower.endsWith(ext))) {
          errors.push(`"${file.name}" is not a supported (${allowedExtensions.join(", ")}) file.`);
          continue;
        }
        if (file.size > maxBytes) {
          errors.push(`"${file.name}" exceeds ${maxSizeMB} MB limit.`);
          continue;
        }
        const key = `${file.name}::${file.size}::${file.lastModified}`;
        if (existingKeys.has(key)) {
          dupCount += 1;
          continue;
        }
        existingKeys.add(key);
        const baseName = file.name.replace(/\.[^.]+$/, "") || "presentation";
        let candidate = `${baseName}_converted${outputExtension}`;
        let suffixIdx = 2;
        const usedNames = new Set(next.map((n) => n.outputName.toLowerCase()));
        while (usedNames.has(candidate.toLowerCase())) {
          candidate = `${baseName}_converted_${suffixIdx}${outputExtension}`;
          suffixIdx += 1;
        }
        next.push({
          id: `${file.name}-${Date.now()}-${Math.random()}`,
          file,
          outputName: candidate,
          stage: "Waiting",
          progress: 0,
        });
      }

      if (dupCount > 0) {
        errors.push(`Skipped ${dupCount} duplicate ${dupCount === 1 ? "file" : "files"}.`);
      }
      if (errors.length > 0) {
        setValidationNotice(errors.join(" "));
      }
      return next;
    });
  };

  const removeItem = (id: string) => setItems((prev) => prev.filter((i) => i.id !== id));

  const clearAll = () => {
    setItems([]);
    setShowResultScreen(false);
    setSingleResultFileName("");
    setValidationNotice(null);
  };

  const updateItem = (id: string, patch: Partial<BatchItem>) => {
    setItems((prev) => prev.map((item) => (item.id === id ? { ...item, ...patch } : item)));
  };

  const processSingleItem = async (item: BatchItem): Promise<void> => {
    updateItem(item.id, { stage: "Uploading", progress: 10, error: undefined });
    try {
      const formData = new FormData();
      formData.append("file", item.file);
      formData.append("tool_slug", toolSlug);

      const uploadRes = await fetch(`${apiUrl}/uploads`, {
        method: "POST",
        body: formData,
        credentials: "include",
      });
      if (!uploadRes.ok) {
        const err = await uploadRes.json().catch(() => ({}));
        throw new Error(err?.detail?.error?.message || "Upload failed.");
      }
      const uploadData = await uploadRes.json();

      updateItem(item.id, { stage: "Analyzing", progress: 25 });

      const jobRes = await fetch(`${apiUrl}/jobs`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          tool_slug: toolSlug,
          storage_path: uploadData.storage_path,
          original_name: item.file.name,
          size_bytes: uploadData.size_bytes,
          ppt_mode: toolSlug === "pdf-to-powerpoint" ? pptMode : undefined,
        }),
      });
      if (!jobRes.ok) {
        const err = await jobRes.json().catch(() => ({}));
        throw new Error(err?.detail?.error?.message || "Failed to create conversion job.");
      }
      const jobData = await jobRes.json();
      const jobId = jobData.job_id as string;

      await new Promise<void>((resolve, reject) => {
        const poll = async () => {
          try {
            const stRes = await fetch(`${apiUrl}/jobs/${jobId}`, { credentials: "include" });
            if (!stRes.ok) throw new Error("Unable to check conversion status.");
            const st = await stRes.json();
            if (st.status === "completed") {
              updateItem(item.id, {
                jobId,
                stage: "Completed",
                progress: 100,
                downloadUrl: `${apiUrl}/jobs/${jobId}/download`,
              });
              resolve();
              return;
            }
            if (st.status === "failed") {
              reject(new Error(`Conversion failed (${st.error_code || "PROCESSING_FAILED"}).`));
              return;
            }
            const pct = typeof st.progress === "number" ? st.progress : 45;
            updateItem(item.id, {
              jobId,
              progress: Math.max(25, Math.min(95, pct)),
              stage: mapStage(pct),
            });
            setTimeout(poll, 750);
          } catch (err) {
            reject(err);
          }
        };
        poll();
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Conversion failed.";
      updateItem(item.id, { stage: "Failed", progress: 0, error: msg });
    }
  };

  const runBatch = async (targetIds?: string[]) => {
    const queue = items.filter((item) =>
      targetIds ? targetIds.includes(item.id) : item.stage === "Waiting" || item.stage === "Failed"
    );
    if (queue.length === 0) return;

    setIsProcessingBatch(true);
    setValidationNotice(null);

    const concurrency = 2;
    let cursor = 0;
    const worker = async () => {
      while (cursor < queue.length) {
        const current = queue[cursor++];
        await processSingleItem(current);
      }
    };

    await Promise.all(
      Array.from({ length: Math.min(concurrency, queue.length) }, () => worker())
    );
    setIsProcessingBatch(false);
    setShowResultScreen(true);
  };

  const handleDownloadAllZip = async () => {
    const completedJobIds = items
      .filter((i) => i.stage === "Completed" && i.jobId)
      .map((i) => i.jobId as string);
    if (completedJobIds.length < 2) return;

    setIsDownloadingZip(true);
    try {
      const res = await fetch(`${apiUrl}/jobs/batch-zip`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ job_ids: completedJobIds }),
      });
      if (!res.ok) throw new Error("Failed to generate ZIP archive.");
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `PDFNext_${toolSlug}_files.zip`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
    } catch (err: unknown) {
      setValidationNotice(err instanceof Error ? err.message : "Could not download ZIP.");
    } finally {
      setIsDownloadingZip(false);
    }
  };

  const totalBytes = items.reduce((sum, i) => sum + i.file.size, 0);
  const completedItems = items.filter((i) => i.stage === "Completed" && i.downloadUrl);
  const completedCount = completedItems.length;
  const failedItems = items.filter((i) => i.stage === "Failed");
  const pendingCount = items.filter((i) => i.stage === "Waiting" || i.stage === "Failed").length;
  const overallProgress =
    items.length === 0 ? 0 : Math.round(items.reduce((s, i) => s + i.progress, 0) / items.length);

  if (showResultScreen && !isProcessingBatch && completedCount > 0) {
    if (items.length === 1 || completedCount === 1) {
      const single = completedItems[0];
      const activeName = singleResultFileName || single.outputName;

      return (
        <ProcessingResultScreen
          title={`${toolName} Completed`}
          statusDescription={`Converted "${single.file.name}" into ${outputLabel} format.`}
          downloadUrl={single.downloadUrl as string}
          downloadFileName={activeName}
          downloadButtonLabel={`Download ${outputLabel}`}
          originalFileName={single.file.name}
          fileSize={single.file.size}
          isServerProcessed={true}
          toolSlug={toolSlug}
          onUpdateDownloadFileName={setSingleResultFileName}
          onStartOver={clearAll}
          onContinueEditing={() => setShowResultScreen(false)}
          customPreviewSlot={
            items.length > 1 ? (
              <Card className="border shadow-sm">
                <CardHeader className="pb-3 border-b">
                  <CardTitle className="text-sm font-semibold">
                    Batch Results ({completedCount} succeeded, {failedItems.length} failed)
                  </CardTitle>
                </CardHeader>
                <CardContent className="p-4 divide-y">
                  {items.map((item) => (
                    <div key={item.id} className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-medium truncate">
                          {item.stage === "Completed" ? item.outputName : item.file.name}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          Source: {item.file.name} ({formatBytes(item.file.size)}) Â· {item.stage}
                          {item.error ? ` â€” ${item.error}` : ""}
                        </p>
                      </div>
                      {item.stage === "Completed" && item.downloadUrl ? (
                        <Button size="sm" variant="outline" className="h-8 text-xs gap-1.5" asChild>
                          <a href={item.downloadUrl} download={item.outputName}>
                            <Download className="size-3.5" />
                            <span>Download {outputLabel}</span>
                          </a>
                        </Button>
                      ) : item.stage === "Failed" ? (
                        <Button size="sm" variant="outline" onClick={() => runBatch([item.id])} className="h-8 text-xs gap-1">
                          <RefreshCw className="size-3.5" />
                          <span>Retry</span>
                        </Button>
                      ) : null}
                    </div>
                  ))}
                </CardContent>
              </Card>
            ) : undefined
          }
        />
      );
    }

    return (
      <ProcessingResultScreen
        title={`${completedCount} Files Converted`}
        statusDescription={`Successfully converted ${completedCount} of ${items.length} files to ${outputLabel}.`}
        downloadUrl={completedItems[0].downloadUrl as string}
        downloadFileName={`PDFNext_${toolSlug}_files.zip`}
        downloadButtonLabel={`Download All as ZIP (${completedCount})`}
        onPrimaryDownload={handleDownloadAllZip}
        isPrimaryDownloadLoading={isDownloadingZip}
        fileSize={totalBytes}
        isServerProcessed={true}
        toolSlug={toolSlug}
        onStartOver={clearAll}
        onContinueEditing={() => setShowResultScreen(false)}
        secondaryActions={
          failedItems.length > 0 ? (
            <Button
              type="button"
              variant="outline"
              size="lg"
              onClick={() => runBatch(failedItems.map((f) => f.id))}
              className="h-11 px-4 text-xs font-medium gap-1.5 rounded-xl"
            >
              <RefreshCw className="size-4" />
              <span>Retry Failed ({failedItems.length})</span>
            </Button>
          ) : undefined
        }
        customPreviewSlot={
          <Card className="border shadow-sm">
            <CardHeader className="pb-3 border-b flex flex-row items-center justify-between">
              <CardTitle className="text-sm font-semibold">
                Converted {outputLabel} Files ({completedCount} ready{failedItems.length > 0 ? `, ${failedItems.length} failed` : ""})
              </CardTitle>
              <Button
                type="button"
                size="sm"
                disabled={isDownloadingZip}
                onClick={handleDownloadAllZip}
                className="h-8 text-xs gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white"
              >
                {isDownloadingZip ? <Loader2 className="size-3.5 animate-spin" /> : <Archive className="size-3.5" />}
                <span>Download All as ZIP</span>
              </Button>
            </CardHeader>
            <CardContent className="p-4 divide-y">
              {items.map((item) => (
                <div key={item.id} className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-8 h-8 rounded-lg bg-orange-50 dark:bg-orange-500/15 text-orange-600 dark:text-orange-400 flex items-center justify-center shrink-0">
                      <Presentation className="size-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold truncate">
                        {item.stage === "Completed" ? item.outputName : item.file.name}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {item.stage} â€¢ {formatBytes(item.file.size)}
                        {item.error ? ` â€” ${item.error}` : ""}
                      </p>
                    </div>
                  </div>
                  {item.stage === "Completed" && item.downloadUrl ? (
                    <Button size="sm" variant="outline" className="h-8 text-xs gap-1.5 shrink-0" asChild>
                      <a href={item.downloadUrl} download={item.outputName}>
                        <Download className="size-3.5" />
                        <span>Download {outputLabel}</span>
                      </a>
                    </Button>
                  ) : item.stage === "Failed" ? (
                    <Button size="sm" variant="outline" onClick={() => runBatch([item.id])} className="h-8 text-xs gap-1 shrink-0">
                      <RefreshCw className="size-3.5" />
                      <span>Retry</span>
                    </Button>
                  ) : null}
                </div>
              ))}
            </CardContent>
          </Card>
        }
      />
    );
  }

  if (items.length === 0) {
    return (
      <div className="w-full max-w-4xl mx-auto flex flex-col gap-4">
        <Dropzone
          accept={accept}
          multiple={true}
          maxFiles={maxFiles}
          maxSizeMB={maxSizeMB}
          onFilesSelected={addFiles}
        />
        {validationNotice && (
          <div className="flex items-center gap-2 p-3 text-xs text-destructive bg-destructive/10 rounded-xl border border-destructive/20">
            <AlertCircle className="size-4 shrink-0" />
            <span>{validationNotice}</span>
          </div>
        )}
      </div>
    );
  }

  return (
    <div
      className="w-full max-w-6xl mx-auto relative"
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes("Files")) {
          e.preventDefault();
          setIsWorkspaceDragOver(true);
        }
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node)) {
          setIsWorkspaceDragOver(false);
        }
      }}
      onDrop={(e) => {
        setIsWorkspaceDragOver(false);
        if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
          e.preventDefault();
          addFiles(Array.from(e.dataTransfer.files));
        }
      }}
    >
      {isWorkspaceDragOver && (
        <div className="absolute inset-0 z-30 rounded-2xl border-2 border-dashed border-blue-500 bg-blue-50/85 dark:bg-blue-950/75 backdrop-blur-xs flex flex-col items-center justify-center pointer-events-none">
          <Plus className="size-10 text-blue-600 dark:text-blue-400 mb-2" />
          <p className="text-base font-bold text-slate-900 dark:text-white">Drop files to add to batch</p>
        </div>
      )}

      <input
        ref={addMoreInputRef}
        type="file"
        accept={accept}
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files) {
            addFiles(Array.from(e.target.files));
            e.target.value = "";
          }
        }}
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-8 flex flex-col gap-4">
          <Card className="border shadow-sm">
            <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b">
              <div className="flex items-center gap-2.5 flex-wrap">
                <CardTitle className="text-base font-semibold">
                  Selected Files ({items.length})
                </CardTitle>
                <Badge variant="outline" className="text-xs font-mono">
                  {formatBytes(totalBytes)}
                </Badge>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={isProcessingBatch || items.length >= maxFiles}
                  onClick={() => addMoreInputRef.current?.click()}
                  className="text-xs h-8 gap-1.5"
                >
                  <Plus className="size-3.5" />
                  <span>Add More Files</span>
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={isProcessingBatch}
                  onClick={clearAll}
                  className="text-xs h-8 text-muted-foreground hover:text-destructive"
                >
                  Clear All
                </Button>
              </div>
            </CardHeader>

            <CardContent className="p-4 flex flex-col gap-3">
              {validationNotice && (
                <div className="flex items-center gap-2 p-3 text-xs text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/30 rounded-lg border border-amber-200 dark:border-amber-800">
                  <AlertCircle className="size-4 shrink-0" />
                  <span>{validationNotice}</span>
                </div>
              )}

              {(isProcessingBatch || completedCount > 0) && (
                <div className="p-3 rounded-xl border bg-muted/20 flex flex-col gap-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-foreground">
                      Batch Progress ({completedCount} of {items.length} converted)
                    </span>
                    <span className="font-mono font-semibold">{overallProgress}%</span>
                  </div>
                  <Progress value={overallProgress} className="h-2" />
                </div>
              )}

              <div className="divide-y rounded-xl border bg-card">
                {items.map((item) => {
                  const isDone = item.stage === "Completed";
                  const isFailed = item.stage === "Failed";
                  const isActive = !isDone && !isFailed && item.stage !== "Waiting";
                  return (
                    <div key={item.id} className="p-3.5 flex flex-col gap-2">
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-9 h-9 rounded-lg bg-orange-50 dark:bg-orange-500/15 text-orange-600 dark:text-orange-400 flex items-center justify-center shrink-0">
                            <FileText className="size-4" />
                          </div>
                          <div className="flex flex-col min-w-0">
                            <span className="text-sm font-semibold truncate">
                              {isDone ? item.outputName : item.file.name}
                            </span>
                            <span className="text-xs text-muted-foreground">
                              {formatBytes(item.file.size)} â€¢ {item.stage}
                            </span>
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {isDone && item.downloadUrl && (
                            <Button size="sm" className="h-8 text-xs gap-1.5" asChild>
                              <a href={item.downloadUrl} download={item.outputName}>
                                <Download className="size-3.5" />
                                <span>Download {outputLabel}</span>
                              </a>
                            </Button>
                          )}
                          {isFailed && (
                            <Button type="button" variant="outline" size="sm" disabled={isProcessingBatch} onClick={() => runBatch([item.id])} className="h-8 text-xs gap-1">
                              <RefreshCw className="size-3.5" />
                              <span>Retry</span>
                            </Button>
                          )}
                          {!isActive && (
                            <Button type="button" variant="ghost" size="icon" disabled={isProcessingBatch} onClick={() => removeItem(item.id)} aria-label={`Remove ${item.file.name}`} className="size-8 text-muted-foreground hover:text-destructive">
                              <Trash2 className="size-3.5" />
                            </Button>
                          )}
                        </div>
                      </div>
                      {isActive && <Progress value={item.progress} className="h-1.5" />}
                      {isFailed && item.error && (
                        <p className="text-xs text-destructive bg-destructive/5 border border-destructive/15 rounded-md px-2.5 py-1.5">
                          {item.error}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>

              {(completedCount > 1 || failedItems.length > 0) && (
                <div className="pt-2 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs text-muted-foreground">
                    <CheckCircle2 className="size-4 text-emerald-600" />
                    <span>{completedCount} ready{failedItems.length > 0 ? ` â€¢ ${failedItems.length} failed` : ""}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    {failedItems.length > 0 && (
                      <Button type="button" variant="outline" size="sm" disabled={isProcessingBatch} onClick={() => runBatch(failedItems.map((f) => f.id))} className="h-9 text-xs gap-1.5">
                        <RefreshCw className="size-3.5" />
                        <span>Retry Failed ({failedItems.length})</span>
                      </Button>
                    )}
                    {completedCount > 1 && (
                      <Button type="button" size="sm" disabled={isDownloadingZip} onClick={handleDownloadAllZip} className="h-9 text-xs gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white">
                        {isDownloadingZip ? <Loader2 className="size-3.5 animate-spin" /> : <Archive className="size-3.5" />}
                        <span>Download All as ZIP ({completedCount})</span>
                      </Button>
                    )}
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        <div className="lg:col-span-4 flex flex-col gap-4">
          <Card className="border shadow-sm">
            <CardHeader className="pb-3 border-b">
              <CardTitle className="text-sm font-semibold">{toolName} Settings</CardTitle>
            </CardHeader>
            <CardContent className="p-4 flex flex-col gap-4">
              {toolSlug === "pdf-to-powerpoint" ? (
                <div className="flex flex-col gap-2">
                  <button
                    type="button"
                    disabled={isProcessingBatch}
                    onClick={() => setPptMode("editable")}
                    className={cn(
                      "text-left p-3 rounded-xl border transition-all flex flex-col gap-1",
                      pptMode === "editable"
                        ? "border-blue-600 bg-blue-50/70 dark:bg-blue-500/10 ring-2 ring-blue-500/20"
                        : "border-border"
                    )}
                  >
                    <span className="text-xs font-semibold">Editable Hybrid Mode</span>
                    <span className="text-[11px] text-muted-foreground">
                      Reconstructs editable text boxes, tables, and separate image objects.
                    </span>
                  </button>
                  <button
                    type="button"
                    disabled={isProcessingBatch}
                    onClick={() => setPptMode("visual")}
                    className={cn(
                      "text-left p-3 rounded-xl border transition-all flex flex-col gap-1",
                      pptMode === "visual"
                        ? "border-blue-600 bg-blue-50/70 dark:bg-blue-500/10 ring-2 ring-blue-500/20"
                        : "border-border"
                    )}
                  >
                    <span className="text-xs font-semibold">Visual Fidelity Mode</span>
                    <span className="text-[11px] text-muted-foreground">
                      Prioritizes exact slide appearance with speaker notes over element editing.
                    </span>
                  </button>
                </div>
              ) : (
                <p className="text-xs text-muted-foreground leading-relaxed">
                  Preserves slide dimensions, backgrounds, typography, tables, and graphics as vector PDF pages.
                </p>
              )}

              <div className="pt-2 border-t flex flex-col gap-3">
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span>Files in batch</span>
                  <span className="font-semibold text-foreground">{items.length} file{items.length === 1 ? "" : "s"}</span>
                </div>
                <Button
                  type="button"
                  size="lg"
                  disabled={isProcessingBatch || pendingCount === 0}
                  onClick={() => runBatch()}
                  className="w-full h-11 text-sm font-semibold gap-2"
                >
                  {isProcessingBatch ? (
                    <>
                      <Loader2 className="size-4 animate-spin" />
                      <span>Converting...</span>
                    </>
                  ) : (
                    <>
                      <Presentation className="size-4" />
                      <span>Convert to {outputLabel} ({pendingCount > 0 ? pendingCount : items.length})</span>
                    </>
                  )}
                </Button>
                <span className="text-[11px] text-muted-foreground flex items-center gap-1.5">
                  <Shield className="size-3.5 text-emerald-600 shrink-0" />
                  Isolated server conversion â€¢ 60-minute auto-purge.
                </span>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
