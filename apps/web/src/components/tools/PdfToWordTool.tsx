"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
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
  ScanText,
  FileCheck2,
  Shield,
  Lock,
  Sparkles,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Dropzone } from "./Dropzone";
import { ProcessingResultScreen } from "./ProcessingResultScreen";
import { cn, formatBytes } from "@/lib/utils";
import {
  DEFAULT_PDF_TO_WORD_ENTITLEMENTS,
  canUseFeature,
  type PdfToWordFeatureConfig,
} from "@/config/entitlements";

type FileStage =
  | "Waiting"
  | "Uploading"
  | "Analyzing PDF"
  | "Extracting content"
  | "Reconstructing document layout"
  | "Applying OCR"
  | "Generating DOCX"
  | "Completed"
  | "Failed";

interface BatchPdfItem {
  id: string;
  file: File;
  outputName: string;
  stage: FileStage;
  progress: number;
  jobId?: string;
  downloadUrl?: string;
  error?: string;
}

const MAX_FILES = 20;
const MAX_SIZE_MB = 40;
const MAX_POLL_DURATION_MS = 150_000;

async function fetchWithTimeout(
  input: RequestInfo | URL,
  init: RequestInit = {},
  timeoutMs = 30_000
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(input, { ...init, signal: controller.signal });
  } catch (err: unknown) {
    if (err instanceof DOMException && err.name === "AbortError") {
      throw new Error("Request timed out while communicating with the conversion server.");
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

function mapProgressToStage(progress: number, useOcr: boolean): FileStage {
  if (progress < 35) return "Analyzing PDF";
  if (progress < 55) return "Extracting content";
  if (progress < 85) return useOcr ? "Applying OCR" : "Reconstructing document layout";
  if (progress < 100) return "Generating DOCX";
  return "Completed";
}

export function PdfToWordTool() {
  const [items, setItems] = useState<BatchPdfItem[]>([]);
  const [selectedEngine, setSelectedEngine] = useState<"free" | "pro">("free");
  const [showUpgradePrompt, setShowUpgradePrompt] = useState(false);
  const [ocrMode, setOcrMode] = useState<"no_ocr" | "ocr">("no_ocr");
  const [entitlements, setEntitlements] = useState<PdfToWordFeatureConfig>(
    DEFAULT_PDF_TO_WORD_ENTITLEMENTS
  );
  const [isProcessingBatch, setIsProcessingBatch] = useState(false);
  const [isDownloadingZip, setIsDownloadingZip] = useState(false);
  const [showResultScreen, setShowResultScreen] = useState(false);
  const [singleResultFileName, setSingleResultFileName] = useState("");
  const [validationNotice, setValidationNotice] = useState<string | null>(null);
  const [isWorkspaceDragOver, setIsWorkspaceDragOver] = useState(false);

  const addMoreInputRef = useRef<HTMLInputElement>(null);
  const apiUrl = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000/api/v1";

  useEffect(() => {
    fetch(`${apiUrl}/jobs/tool-options/pdf-to-word`, { credentials: "include" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.features) {
          const isPro = Boolean(data.user_has_premium);
          setEntitlements({
            noOcrAccess: data.features.no_ocr === "PREMIUM" ? "PREMIUM" : "FREE",
            ocrAccess: data.features.ocr === "PREMIUM" ? "PREMIUM" : "FREE",
            userHasPremium: isPro,
          });
          if (isPro) {
            setSelectedEngine("pro");
          }
        }
      })
      .catch(() => {
        // Use centralized defaults
      });
  }, [apiUrl]);

  const addFiles = (incoming: File[]) => {
    setValidationNotice(null);
    const maxBytes = MAX_SIZE_MB * 1024 * 1024;
    const errors: string[] = [];
    let skippedDuplicates = 0;

    setItems((prev) => {
      const existingKeys = new Set(
        prev.map((p) => `${p.file.name}::${p.file.size}::${p.file.lastModified}`)
      );
      const next = [...prev];

      for (const file of incoming) {
        if (next.length >= MAX_FILES) {
          errors.push(`Maximum ${MAX_FILES} PDF files allowed per batch.`);
          break;
        }
        const isPdf =
          file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");
        if (!isPdf) {
          errors.push(`"${file.name}" is not a PDF file.`);
          continue;
        }
        if (file.size > maxBytes) {
          errors.push(`"${file.name}" exceeds ${MAX_SIZE_MB} MB limit.`);
          continue;
        }
        const key = `${file.name}::${file.size}::${file.lastModified}`;
        if (existingKeys.has(key)) {
          skippedDuplicates += 1;
          continue;
        }
        existingKeys.add(key);
        const baseName = file.name.replace(/\.pdf$/i, "") || "document";
        next.push({
          id: `${file.name}-${Date.now()}-${Math.random()}`,
          file,
          outputName: `${baseName}.docx`,
          stage: "Waiting",
          progress: 0,
        });
      }

      if (skippedDuplicates > 0) {
        errors.push(
          `Skipped ${skippedDuplicates} duplicate ${skippedDuplicates === 1 ? "file" : "files"}.`
        );
      }
      if (errors.length > 0) {
        setValidationNotice(errors.join(" "));
      }
      return next;
    });
  };

  const removeItem = (id: string) => {
    setItems((prev) => prev.filter((item) => item.id !== id));
  };

  const clearAll = () => {
    setItems([]);
    setShowResultScreen(false);
    setSingleResultFileName("");
    setValidationNotice(null);
  };

  const updateItem = (id: string, patch: Partial<BatchPdfItem>) => {
    setItems((prev) =>
      prev.map((item) => (item.id === id ? { ...item, ...patch } : item))
    );
  };

  const processSingleItem = async (item: BatchPdfItem, useOcr: boolean): Promise<void> => {
    updateItem(item.id, { stage: "Uploading", progress: 10, error: undefined });

    try {
      const formData = new FormData();
      formData.append("file", item.file);
      formData.append("tool_slug", "pdf-to-word");

      const uploadRes = await fetchWithTimeout(`${apiUrl}/uploads`, {
        method: "POST",
        body: formData,
        credentials: "include",
      }, 60_000);
      if (!uploadRes.ok) {
        const err = await uploadRes.json().catch(() => ({}));
        throw new Error(err?.detail?.error?.message || "Upload failed.");
      }
      const uploadData = await uploadRes.json();

      updateItem(item.id, { stage: "Analyzing PDF", progress: 25 });

      const jobRes = await fetchWithTimeout(`${apiUrl}/jobs`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          tool_slug: "pdf-to-word",
          storage_path: uploadData.storage_path,
          original_name: item.file.name,
          size_bytes: uploadData.size_bytes,
          ocr: useOcr,
          user_tier: entitlements.userHasPremium ? selectedEngine : "free",
          layout_mode: "exact",
        }),
      }, 30_000);
      if (!jobRes.ok) {
        const err = await jobRes.json().catch(() => ({}));
        throw new Error(err?.detail?.error?.message || "Failed to create conversion job.");
      }
      const jobData = await jobRes.json();
      const jobId = jobData.job_id as string;

      // Poll until completed or failed (with hard client-side timeout)
      const pollStartedAt = Date.now();
      await new Promise<void>((resolve, reject) => {
        const poll = async () => {
          try {
            if (Date.now() - pollStartedAt > MAX_POLL_DURATION_MS) {
              reject(new Error("Conversion timed out. Please try again with a smaller or simpler PDF."));
              return;
            }
            const stRes = await fetchWithTimeout(`${apiUrl}/jobs/${jobId}`, {
              credentials: "include",
            }, 15_000);
            if (!stRes.ok) {
              const err = await stRes.json().catch(() => ({}));
              throw new Error(err?.detail?.error?.message || "Unable to check conversion status.");
            }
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
            if (st.status === "failed" || st.status === "cancelled" || st.status === "expired") {
              reject(
                new Error(
                  st.error_message ||
                    `Conversion failed (${st.error_code || "PROCESSING_FAILED"}).`
                )
              );
              return;
            }
            const rawPct = typeof st.progress === "number" ? st.progress : 25;
            const pct = st.status === "queued" ? 25 : Math.max(25, Math.min(95, rawPct));
            updateItem(item.id, {
              jobId,
              progress: pct,
              stage: mapProgressToStage(pct, useOcr),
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
    const useOcr = ocrMode === "ocr";
    if (useOcr && !canUseFeature(entitlements.ocrAccess, entitlements.userHasPremium)) {
      setValidationNotice("OCR mode requires a Pro subscription.");
      return;
    }

    const queue = items.filter((item) =>
      targetIds
        ? targetIds.includes(item.id)
        : item.stage === "Waiting" || item.stage === "Failed"
    );
    if (queue.length === 0) return;

    setIsProcessingBatch(true);
    setValidationNotice(null);

    // Bounded concurrency (2 files at a time) to protect server memory
    const concurrency = 2;
    let cursor = 0;

    const worker = async () => {
      while (cursor < queue.length) {
        const current = queue[cursor++];
        await processSingleItem(current, useOcr);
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

    if (completedJobIds.length === 0) return;
    setIsDownloadingZip(true);
    try {
      const res = await fetch(`${apiUrl}/jobs/batch-zip`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ job_ids: completedJobIds }),
      });
      if (!res.ok) {
        throw new Error("Failed to generate ZIP archive.");
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "PDFNext_converted_word_files.zip";
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
    } catch (err: unknown) {
      setValidationNotice(
        err instanceof Error ? err.message : "Could not download ZIP archive."
      );
    } finally {
      setIsDownloadingZip(false);
    }
  };

  const totalBytes = items.reduce((sum, i) => sum + i.file.size, 0);
  const completedItems = items.filter((i) => i.stage === "Completed" && i.downloadUrl);
  const completedCount = completedItems.length;
  const failedItems = items.filter((i) => i.stage === "Failed");
  const pendingCount = items.filter(
    (i) => i.stage === "Waiting" || i.stage === "Failed"
  ).length;
  const overallProgress =
    items.length === 0
      ? 0
      : Math.round(items.reduce((sum, i) => sum + i.progress, 0) / items.length);

  const ocrLocked =
    entitlements.ocrAccess === "PREMIUM" && !entitlements.userHasPremium;

  // Global Result UI integration after conversion completes
  if (showResultScreen && !isProcessingBatch && completedCount > 0) {
    // Single-file result (or multi-file batch with only 1 successful output): direct .docx download, NO ZIP
    if (items.length === 1 || completedCount === 1) {
      const single = completedItems[0];
      const activeName = singleResultFileName || single.outputName;

      return (
        <ProcessingResultScreen
          title="PDF to Word Completed"
          statusDescription={
            items.length === 1
              ? `Converted "${single.file.name}" into an editable Microsoft Word (.docx) document.`
              : `1 of ${items.length} files converted to editable Microsoft Word (.docx).`
          }
          downloadUrl={single.downloadUrl as string}
          downloadFileName={activeName}
          downloadButtonLabel="Download DOCX"
          originalFileName={single.file.name}
          fileSize={single.file.size}
          isServerProcessed={true}
          toolSlug="pdf-to-word"
          onUpdateDownloadFileName={setSingleResultFileName}
          onStartOver={clearAll}
          onContinueEditing={() => setShowResultScreen(false)}
          customPreviewSlot={
            items.length > 1 ? (
              <Card className="border shadow-sm">
                <CardHeader className="pb-3 border-b">
                  <CardTitle className="text-sm font-semibold">
                    Batch Conversion Results ({completedCount} succeeded, {failedItems.length} failed)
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
                          {item.stage}
                          {item.error ? ` â€” ${item.error}` : ""}
                        </p>
                      </div>
                      {item.stage === "Completed" && item.downloadUrl ? (
                        <Button size="sm" variant="outline" className="h-8 text-xs gap-1.5" asChild>
                          <a href={item.downloadUrl} download={item.outputName}>
                            <Download className="size-3.5" />
                            <span>Download DOCX</span>
                          </a>
                        </Button>
                      ) : item.stage === "Failed" ? (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => runBatch([item.id])}
                          className="h-8 text-xs gap-1"
                        >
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

    // Multiple successful conversions: Download All as ZIP + individual DOCX downloads
    return (
      <ProcessingResultScreen
        title={`${completedCount} PDFs Converted to Word`}
        statusDescription={`Successfully converted ${completedCount} of ${items.length} PDF files into editable DOCX documents.`}
        downloadUrl={completedItems[0].downloadUrl as string}
        downloadFileName="PDFNext_converted_word_files.zip"
        downloadButtonLabel={`Download All as ZIP (${completedCount})`}
        onPrimaryDownload={handleDownloadAllZip}
        isPrimaryDownloadLoading={isDownloadingZip}
        fileSize={totalBytes}
        isServerProcessed={true}
        toolSlug="pdf-to-word"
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
                Converted Word Files ({completedCount} ready{failedItems.length > 0 ? `, ${failedItems.length} failed` : ""})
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
                    <div className="w-8 h-8 rounded-lg bg-blue-50 dark:bg-blue-500/15 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
                      <FileText className="size-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold truncate">
                        {item.stage === "Completed" ? item.outputName : item.file.name}
                      </p>
                      <p
                        className={cn(
                          "text-xs",
                          item.stage === "Completed"
                            ? "text-emerald-600 dark:text-emerald-400"
                            : item.stage === "Failed"
                            ? "text-destructive"
                            : "text-muted-foreground"
                        )}
                      >
                        {item.stage} â€¢ {formatBytes(item.file.size)}
                        {item.error ? ` â€” ${item.error}` : ""}
                      </p>
                    </div>
                  </div>
                  {item.stage === "Completed" && item.downloadUrl ? (
                    <Button size="sm" variant="outline" className="h-8 text-xs gap-1.5 shrink-0" asChild>
                      <a href={item.downloadUrl} download={item.outputName}>
                        <Download className="size-3.5" />
                        <span>Download DOCX</span>
                      </a>
                    </Button>
                  ) : item.stage === "Failed" ? (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => runBatch([item.id])}
                      className="h-8 text-xs gap-1 shrink-0"
                    >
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
          accept="application/pdf"
          multiple={true}
          maxFiles={MAX_FILES}
          maxSizeMB={MAX_SIZE_MB}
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
          <p className="text-base font-bold text-slate-900 dark:text-white">
            Drop PDF files to add to batch
          </p>
        </div>
      )}

      <input
        ref={addMoreInputRef}
        type="file"
        accept="application/pdf"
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
        {/* Left: Multi-file Queue & Results */}
        <div className="lg:col-span-8 flex flex-col gap-4">
          <Card className="border shadow-sm">
            <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b">
              <div className="flex items-center gap-2.5 flex-wrap">
                <CardTitle className="text-base font-semibold">
                  Selected PDFs ({items.length})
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
                  disabled={isProcessingBatch || items.length >= MAX_FILES}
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
                  const isActive =
                    !isDone && !isFailed && item.stage !== "Waiting";

                  return (
                    <div
                      key={item.id}
                      className="p-3.5 flex flex-col gap-2.5 hover:bg-muted/20 transition-colors"
                    >
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-9 h-9 rounded-lg bg-blue-50 dark:bg-blue-500/15 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
                            <FileText className="size-4" />
                          </div>
                          <div className="flex flex-col min-w-0">
                            <span className="text-sm font-semibold text-foreground truncate">
                              {isDone ? item.outputName : item.file.name}
                            </span>
                            <div className="flex items-center gap-2 text-xs text-muted-foreground">
                              <span>{formatBytes(item.file.size)}</span>
                              <span>â€¢</span>
                              <span
                                className={cn(
                                  "font-medium",
                                  isDone && "text-emerald-600 dark:text-emerald-400",
                                  isFailed && "text-destructive",
                                  isActive && "text-blue-600 dark:text-blue-400"
                                )}
                              >
                                {item.stage}
                              </span>
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          {isDone && item.downloadUrl && (
                            <Button size="sm" className="h-8 text-xs gap-1.5" asChild>
                              <a href={item.downloadUrl} download={item.outputName}>
                                <Download className="size-3.5" />
                                <span>Download DOCX</span>
                              </a>
                            </Button>
                          )}

                          {isFailed && (
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              disabled={isProcessingBatch}
                              onClick={() => runBatch([item.id])}
                              className="h-8 text-xs gap-1"
                            >
                              <RefreshCw className="size-3.5" />
                              <span>Retry</span>
                            </Button>
                          )}

                          {!isActive && (
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              disabled={isProcessingBatch}
                              onClick={() => removeItem(item.id)}
                              aria-label={`Remove ${item.file.name}`}
                              className="size-8 text-muted-foreground hover:text-destructive"
                            >
                              <Trash2 className="size-3.5" />
                            </Button>
                          )}
                        </div>
                      </div>

                      {isActive && (
                        <div className="flex items-center gap-2">
                          <Progress value={item.progress} className="h-1.5 flex-1" />
                          <span className="text-[11px] font-mono text-muted-foreground w-8 text-right">
                            {item.progress}%
                          </span>
                        </div>
                      )}

                      {isFailed && item.error && (
                        <p className="text-xs text-destructive bg-destructive/5 border border-destructive/15 rounded-md px-2.5 py-1.5">
                          {item.error}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>

              {(completedCount > 0 || failedItems.length > 0) && (
                <div className="pt-2 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs text-muted-foreground">
                    <CheckCircle2 className="size-4 text-emerald-600" />
                    <span>
                      {completedCount} ready{failedItems.length > 0 ? ` â€¢ ${failedItems.length} failed` : ""}
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    {failedItems.length > 0 && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={isProcessingBatch}
                        onClick={() => runBatch(failedItems.map((f) => f.id))}
                        className="h-9 text-xs gap-1.5"
                      >
                        <RefreshCw className="size-3.5" />
                        <span>Retry Failed ({failedItems.length})</span>
                      </Button>
                    )}

                    {completedCount > 1 && (
                      <Button
                        type="button"
                        size="sm"
                        disabled={isDownloadingZip}
                        onClick={handleDownloadAllZip}
                        className="h-9 text-xs gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white"
                      >
                        {isDownloadingZip ? (
                          <Loader2 className="size-3.5 animate-spin" />
                        ) : (
                          <Archive className="size-3.5" />
                        )}
                        <span>Download All as ZIP ({completedCount})</span>
                      </Button>
                    )}
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Right: Settings Panel */}
        <div className="lg:col-span-4 flex flex-col gap-4">
          <Card className="border shadow-sm">
            <CardHeader className="pb-3 border-b">
              <CardTitle className="text-sm font-semibold">
                Conversion Settings
              </CardTitle>
            </CardHeader>
            <CardContent className="p-4 flex flex-col gap-4">
              {/* Engine / Quality Selector */}
              <div className="flex flex-col gap-2">
                <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Conversion Engine
                </span>
                <button
                  type="button"
                  disabled={isProcessingBatch}
                  onClick={() => {
                    setSelectedEngine("free");
                    setShowUpgradePrompt(false);
                  }}
                  className={cn(
                    "text-left p-3 rounded-xl border transition-all flex flex-col gap-1",
                    selectedEngine === "free"
                      ? "border-blue-600 bg-blue-50/70 dark:bg-blue-500/10 ring-2 ring-blue-500/20"
                      : "border-border hover:border-slate-300 dark:hover:border-white/20"
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-foreground">
                      Standard Engine
                    </span>
                    <Badge variant="outline" className="text-[10px] font-mono">
                      FREE
                    </Badge>
                  </div>
                  <p className="text-xs text-muted-foreground leading-relaxed">
                    Unlimited pure-Python conversion for all guests and free users.
                  </p>
                </button>

                <button
                  type="button"
                  disabled={isProcessingBatch}
                  onClick={() => {
                    if (entitlements.userHasPremium) {
                      setSelectedEngine("pro");
                      setShowUpgradePrompt(false);
                    } else {
                      setShowUpgradePrompt(true);
                    }
                  }}
                  className={cn(
                    "text-left p-3 rounded-xl border transition-all flex flex-col gap-1",
                    selectedEngine === "pro" && entitlements.userHasPremium
                      ? "border-amber-500 bg-amber-50/70 dark:bg-amber-500/10 ring-2 ring-amber-500/20"
                      : "border-border hover:border-slate-300 dark:hover:border-white/20"
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-foreground flex items-center gap-1.5">
                      <Sparkles className="size-4 text-amber-500" />
                      Pro AI Engine (Adobe Powered)
                    </span>
                    <Badge className="text-[10px] font-mono gap-1 bg-amber-500 text-white">
                      {!entitlements.userHasPremium && <Lock className="size-2.5" />}
                      PRO
                    </Badge>
                  </div>
                  <p className="text-xs text-muted-foreground leading-relaxed">
                    Highest-accuracy layout, complex tables, and typography reconstruction.
                  </p>
                </button>

                {showUpgradePrompt && !entitlements.userHasPremium && (
                  <div className="p-3 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-xs text-amber-900 dark:text-amber-200 flex flex-col gap-2">
                    <span>
                      Pro AI Engine (Adobe Powered) is available to Pro subscribers. You can continue using Standard Engine for free or upgrade.
                    </span>
                    <div className="flex items-center gap-3">
                      <Link href="/pricing" className="font-semibold text-blue-600 dark:text-blue-400 hover:underline">
                        Upgrade to Pro â†’
                      </Link>
                      <Link href="/login" className="font-medium text-muted-foreground hover:underline">
                        Sign in
                      </Link>
                    </div>
                  </div>
                )}
              </div>

              {/* Option 1: No OCR */}
              <button
                type="button"
                disabled={isProcessingBatch}
                onClick={() => setOcrMode("no_ocr")}
                className={cn(
                  "text-left p-3.5 rounded-xl border transition-all flex flex-col gap-1.5",
                  ocrMode === "no_ocr"
                    ? "border-blue-600 bg-blue-50/70 dark:bg-blue-500/10 ring-2 ring-blue-500/20"
                    : "border-border hover:border-slate-300 dark:hover:border-white/20"
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-foreground flex items-center gap-1.5">
                    <FileCheck2 className="size-4 text-blue-600 dark:text-blue-400" />
                    No OCR
                  </span>
                  <Badge variant="outline" className="text-[10px] font-mono">
                    FREE
                  </Badge>
                </div>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  Convert PDFs with selectable text into editable Word files.
                </p>
              </button>

              {/* Option 2: OCR */}
              <button
                type="button"
                disabled={isProcessingBatch}
                onClick={() => setOcrMode("ocr")}
                className={cn(
                  "text-left p-3.5 rounded-xl border transition-all flex flex-col gap-1.5",
                  ocrMode === "ocr"
                    ? "border-blue-600 bg-blue-50/70 dark:bg-blue-500/10 ring-2 ring-blue-500/20"
                    : "border-border hover:border-slate-300 dark:hover:border-white/20"
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-foreground flex items-center gap-1.5">
                    <ScanText className="size-4 text-blue-600 dark:text-blue-400" />
                    OCR
                  </span>
                  {entitlements.ocrAccess === "PREMIUM" ? (
                    <Badge className="text-[10px] font-mono gap-1 bg-amber-500 text-white">
                      {ocrLocked ? <Lock className="size-2.5" /> : <Sparkles className="size-2.5" />}
                      PREMIUM
                    </Badge>
                  ) : (
                    <Badge variant="outline" className="text-[10px] font-mono">
                      FREE
                    </Badge>
                  )}
                </div>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  Convert scanned PDFs with non-selectable text into editable Word files.
                </p>
              </button>

              {ocrMode === "ocr" && ocrLocked && (
                <div className="p-3 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-xs text-amber-900 dark:text-amber-200 flex flex-col gap-2">
                  <span>OCR conversion is a Premium feature. Upgrade to Pro to unlock batch OCR.</span>
                  <Link href="/pricing" className="font-semibold text-blue-600 dark:text-blue-400 hover:underline">
                    View Pro Plans â†’
                  </Link>
                </div>
              )}

              <div className="pt-2 border-t flex flex-col gap-3">
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span>Files in batch</span>
                  <span className="font-semibold text-foreground">{items.length} PDF{items.length === 1 ? "" : "s"}</span>
                </div>

                <Button
                  type="button"
                  size="lg"
                  disabled={
                    isProcessingBatch ||
                    pendingCount === 0 ||
                    (ocrMode === "ocr" && ocrLocked)
                  }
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
                      <FileText className="size-4" />
                      <span>
                        Convert to Word ({pendingCount > 0 ? pendingCount : items.length})
                      </span>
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
