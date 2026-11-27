"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  FileText,
  ScanText,
  Loader2,
  AlertCircle,
  CheckCircle2,
  Languages,
  Shield,
  Lock,
  Sparkles,
  Plus,
  Trash2,
  RefreshCw,
  Download,
  Archive,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Dropzone } from "./Dropzone";
import { ProcessingResultScreen } from "./ProcessingResultScreen";
import { cn, formatBytes } from "@/lib/utils";

type OcrTier = "standard" | "advanced";
type AccessLevel = "FREE" | "PREMIUM";

type FileStage =
  | "Waiting"
  | "Uploading"
  | "Analyzing"
  | "Running OCR"
  | "Validating"
  | "Completed"
  | "Failed";

interface OcrLanguageOption {
  code: string;
  label: string;
}

interface BatchOcrItem {
  id: string;
  file: File;
  pageCount?: number;
  outputName: string;
  modeUsed: OcrTier;
  stage: FileStage;
  progress: number;
  jobId?: string;
  downloadUrl?: string;
  error?: string;
}

function mapStage(progress: number): FileStage {
  if (progress < 30) return "Analyzing";
  if (progress < 85) return "Running OCR";
  if (progress < 100) return "Validating";
  return "Completed";
}

export function OcrPdfTool() {
  const [items, setItems] = useState<BatchOcrItem[]>([]);
  const [ocrTier, setOcrTier] = useState<OcrTier>("standard");
  const [selectedLanguages, setSelectedLanguages] = useState<string[]>(["eng"]);
  const [forceOcr, setForceOcr] = useState(false);

  const [availableLanguages, setAvailableLanguages] = useState<OcrLanguageOption[]>([]);
  const [tesseractAvailable, setTesseractAvailable] = useState<boolean>(true);
  const [languagesLoaded, setLanguagesLoaded] = useState(false);

  const [entitlements, setEntitlements] = useState<{
    standardAccess: AccessLevel;
    advancedAccess: AccessLevel;
    userHasPremium: boolean;
  }>({
    standardAccess: "FREE",
    advancedAccess: "PREMIUM",
    userHasPremium: false,
  });

  const [isProcessingBatch, setIsProcessingBatch] = useState(false);
  const [isDownloadingZip, setIsDownloadingZip] = useState(false);
  const [showResultScreen, setShowResultScreen] = useState(false);
  const [singleResultFileName, setSingleResultFileName] = useState("");
  const [validationNotice, setValidationNotice] = useState<string | null>(null);
  const [isWorkspaceDragOver, setIsWorkspaceDragOver] = useState(false);

  const addMoreInputRef = useRef<HTMLInputElement>(null);
  const apiUrl = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000/api/v1";
  const maxFiles = 20;
  const maxSizeMB = 40;

  useEffect(() => {
    fetch(`${apiUrl}/jobs/tool-options/ocr-pdf`, { credentials: "include" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.features) {
          setEntitlements({
            standardAccess: data.features.standard === "PREMIUM" ? "PREMIUM" : "FREE",
            advancedAccess: data.features.advanced === "FREE" ? "FREE" : "PREMIUM",
            userHasPremium: Boolean(data.user_has_premium),
          });
        }
      })
      .catch(() => {});

    fetch(`${apiUrl}/jobs/ocr-languages`, { credentials: "include" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data) {
          setTesseractAvailable(Boolean(data.tesseract_available));
          const langs: OcrLanguageOption[] = Array.isArray(data.languages) ? data.languages : [];
          setAvailableLanguages(langs);
          if (langs.length > 0 && !langs.some((l) => l.code === "eng")) {
            setSelectedLanguages([langs[0].code]);
          }
        }
      })
      .catch(() => {})
      .finally(() => setLanguagesLoaded(true));
  }, [apiUrl]);

  const advancedLocked = entitlements.advancedAccess === "PREMIUM" && !entitlements.userHasPremium;

  const inspectPdfPages = async (file: File, itemId: string) => {
    try {
      const pdfjsLib = await import("pdfjs-dist");
      pdfjsLib.GlobalWorkerOptions.workerSrc = `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/${pdfjsLib.version}/pdf.worker.min.js`;
      const buf = await file.arrayBuffer();
      const doc = await pdfjsLib.getDocument({ data: buf }).promise;
      setItems((prev) => prev.map((it) => (it.id === itemId ? { ...it, pageCount: doc.numPages } : it)));
    } catch {
      // Server-side validation will report malformed or encrypted PDFs cleanly
    }
  };

  const addFiles = (incoming: File[]) => {
    setValidationNotice(null);
    const maxBytes = maxSizeMB * 1024 * 1024;
    const errors: string[] = [];
    let dupCount = 0;

    const addedForPageCount: { id: string; file: File }[] = [];

    setItems((prev) => {
      const existingKeys = new Set(
        prev.map((p) => `${p.file.name}::${p.file.size}::${p.file.lastModified}`)
      );
      const next = [...prev];

      for (const file of incoming) {
        if (next.length >= maxFiles) {
          errors.push(`Maximum ${maxFiles} PDFs allowed per batch.`);
          break;
        }
        if (!file.name.toLowerCase().endsWith(".pdf")) {
          errors.push(`"${file.name}" is not a PDF file.`);
          continue;
        }
        if (file.size > maxBytes) {
          errors.push(`"${file.name}" exceeds the ${maxSizeMB} MB limit.`);
          continue;
        }
        const key = `${file.name}::${file.size}::${file.lastModified}`;
        if (existingKeys.has(key)) {
          dupCount += 1;
          continue;
        }
        existingKeys.add(key);
        const id = `${file.name}-${Date.now()}-${Math.random()}`;
        const baseName = file.name.replace(/\.pdf$/i, "") || "document";
        next.push({
          id,
          file,
          outputName: `${baseName}_OCR.pdf`,
          modeUsed: ocrTier,
          stage: "Waiting",
          progress: 0,
        });
        addedForPageCount.push({ id, file });
      }

      if (dupCount > 0) errors.push(`Skipped ${dupCount} duplicate file(s).`);
      if (errors.length > 0) setValidationNotice(errors.join(" "));
      return next;
    });

    addedForPageCount.forEach(({ id, file }) => {
      void inspectPdfPages(file, id);
    });
  };

  const toggleLanguage = (code: string) => {
    setSelectedLanguages((prev) => {
      if (prev.includes(code)) {
        return prev.length > 1 ? prev.filter((c) => c !== code) : prev;
      }
      return [...prev, code];
    });
  };

  const removeItem = (id: string) => setItems((prev) => prev.filter((it) => it.id !== id));

  const clearAll = () => {
    setItems([]);
    setShowResultScreen(false);
    setValidationNotice(null);
  };

  const updateItem = (id: string, patch: Partial<BatchOcrItem>) => {
    setItems((prev) => prev.map((it) => (it.id === id ? { ...it, ...patch } : it)));
  };

  const processSingleItem = async (item: BatchOcrItem): Promise<boolean> => {
    updateItem(item.id, {
      stage: "Uploading",
      progress: 10,
      modeUsed: ocrTier,
      error: undefined,
    });
    try {
      const formData = new FormData();
      formData.append("file", item.file);
      formData.append("tool_slug", "ocr-pdf");

      const uploadRes = await fetch(`${apiUrl}/uploads`, {
        method: "POST",
        credentials: "include",
        body: formData,
      });
      if (!uploadRes.ok) {
        const err = await uploadRes.json().catch(() => ({}));
        throw new Error(err.detail?.error?.message || "Upload failed");
      }
      const uploadData = await uploadRes.json();

      updateItem(item.id, { stage: "Analyzing", progress: 25 });
      const jobRes = await fetch(`${apiUrl}/jobs`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          tool_slug: "ocr-pdf",
          storage_path: uploadData.storage_path,
          original_name: uploadData.original_name,
          size_bytes: uploadData.size_bytes,
          ocr_settings: {
            tier: ocrTier,
            languages: selectedLanguages,
            force_ocr: forceOcr,
          },
        }),
      });
      if (!jobRes.ok) {
        const err = await jobRes.json().catch(() => ({}));
        throw new Error(err.detail?.error?.message || "Could not start OCR job");
      }
      const { job_id } = await jobRes.json();
      updateItem(item.id, { jobId: job_id, stage: "Running OCR", progress: 40 });

      for (let attempt = 0; attempt < 120; attempt++) {
        await new Promise((r) => setTimeout(r, 1000));
        const statusRes = await fetch(`${apiUrl}/jobs/${job_id}`, { credentials: "include" });
        if (!statusRes.ok) continue;
        const jobData = await statusRes.json();

        if (jobData.status === "completed") {
          updateItem(item.id, {
            stage: "Completed",
            progress: 100,
            downloadUrl: `${apiUrl}/jobs/${job_id}/download`,
          });
          return true;
        }
        if (jobData.status === "failed") {
          throw new Error(jobData.error_message || "OCR processing failed");
        }
        const prog = Math.max(40, Math.min(95, Number(jobData.progress || 55)));
        updateItem(item.id, { stage: mapStage(prog), progress: prog });
      }
      throw new Error("OCR job timed out. Please try again.");
    } catch (err: any) {
      updateItem(item.id, {
        stage: "Failed",
        progress: 0,
        error: err?.message || "OCR processing failed",
      });
      return false;
    }
  };

  const runBatch = async (onlyFailed = false) => {
    setValidationNotice(null);
    if (ocrTier === "advanced" && advancedLocked) {
      setValidationNotice("Advanced OCR requires an active Pro subscription. Select Standard OCR or upgrade to Pro.");
      return;
    }
    if (languagesLoaded && !tesseractAvailable) {
      setValidationNotice("Tesseract OCR engine is not currently available on the server.");
      return;
    }
    const targets = items.filter((it) =>
      onlyFailed ? it.stage === "Failed" : it.stage === "Waiting" || it.stage === "Failed"
    );
    if (targets.length === 0) return;

    setIsProcessingBatch(true);
    let idx = 0;
    const concurrency = 2;
    const worker = async () => {
      while (idx < targets.length) {
        const current = targets[idx++];
        await processSingleItem(current);
      }
    };
    await Promise.all(Array.from({ length: Math.min(concurrency, targets.length) }, worker));
    setIsProcessingBatch(false);

    if (items.length === 1) {
      setSingleResultFileName(targets[0]?.outputName || "document_OCR.pdf");
    }
    setShowResultScreen(true);
  };

  const completedItems = items.filter((it) => it.stage === "Completed" && it.downloadUrl);
  const failedItems = items.filter((it) => it.stage === "Failed");
  const totalProgress =
    items.length === 0
      ? 0
      : Math.round(
          items.reduce((acc, it) => acc + (it.stage === "Completed" ? 100 : it.progress), 0) / items.length
        );

  const handleDownloadZip = async () => {
    const jobIds = completedItems.map((it) => it.jobId).filter(Boolean) as string[];
    if (jobIds.length < 2) return;
    setIsDownloadingZip(true);
    try {
      const res = await fetch(`${apiUrl}/jobs/batch-zip`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ job_ids: jobIds }),
      });
      if (!res.ok) throw new Error("ZIP download failed");
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "ocr-pdf-batch.zip";
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch {
      setValidationNotice("Could not generate ZIP archive. You can download individual PDFs below.");
    } finally {
      setIsDownloadingZip(false);
    }
  };

  if (showResultScreen) {
    const singleCompleted = items.length === 1 && completedItems.length === 1 ? completedItems[0] : null;
    const isMulti = completedItems.length > 1;

    return (
      <ProcessingResultScreen
        title="OCR PDF Completed"
        statusDescription={
          singleCompleted
            ? `Recognized searchable text for "${singleCompleted.file.name}" (${singleCompleted.modeUsed === "advanced" ? "Advanced OCR" : "Standard OCR"}).`
            : `${completedItems.length} of ${items.length} PDF(s) converted to searchable PDF.`
        }
        toolSlug="ocr-pdf"
        isServerProcessed
        downloadUrl={singleCompleted?.downloadUrl || "#"}
        downloadFileName={
          singleCompleted ? singleCompleted.outputName : singleResultFileName || "document_OCR.pdf"
        }
        downloadButtonLabel={
          singleCompleted
            ? "Download Searchable PDF"
            : isMulti
              ? isDownloadingZip
                ? "Creating ZIP..."
                : `Download All as ZIP (${completedItems.length})`
              : "Download Searchable PDF"
        }
        onPrimaryDownload={isMulti ? handleDownloadZip : undefined}
        onStartOver={clearAll}
        onContinueEditing={() => setShowResultScreen(false)}
        customPreviewSlot={
          <div className="space-y-3 text-left">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 dark:border-slate-800 dark:bg-slate-900">
              <div className="text-sm font-medium text-slate-800 dark:text-slate-100">
                {completedItems.length} of {items.length} PDF(s) processed
              </div>
              {failedItems.length > 0 && (
                <Button
                  size="sm"
                  variant="outline"
                  disabled={isProcessingBatch}
                  onClick={() => runBatch(true)}
                >
                  <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
                  Retry Failed ({failedItems.length})
                </Button>
              )}
            </div>

            <div className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-950">
              {items.map((item) => (
                <div
                  key={item.id}
                  className="flex flex-col gap-2 p-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      {item.stage === "Completed" ? (
                        <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                      ) : item.stage === "Failed" ? (
                        <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
                      ) : (
                        <Loader2 className="h-4 w-4 shrink-0 animate-spin text-emerald-600" />
                      )}
                      <span className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">
                        {item.stage === "Completed" ? item.outputName : item.file.name}
                      </span>
                      <Badge variant="secondary" className="shrink-0 text-[11px]">
                        {item.modeUsed === "advanced" ? "Advanced OCR" : "Standard OCR"}
                      </Badge>
                    </div>
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                      {formatBytes(item.file.size)}
                      {item.pageCount ? ` · ${item.pageCount} page${item.pageCount > 1 ? "s" : ""}` : ""} ·{" "}
                      {item.error || item.stage}
                    </p>
                  </div>

                  {item.stage === "Completed" && item.downloadUrl && (
                    <a
                      href={item.downloadUrl}
                      download={item.outputName}
                      className="inline-flex shrink-0 items-center justify-center rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-700"
                    >
                      <Download className="mr-1.5 h-3.5 w-3.5" />
                      Download PDF
                    </a>
                  )}
                </div>
              ))}
            </div>

            {isMulti && (
              <div className="flex justify-end">
                <Button onClick={handleDownloadZip} disabled={isDownloadingZip}>
                  <Archive className="mr-2 h-4 w-4" />
                  {isDownloadingZip ? "Preparing ZIP..." : `Download All as ZIP (${completedItems.length})`}
                </Button>
              </div>
            )}
          </div>
        }
      />
    );
  }

  return (
    <div
      className={cn(
        "space-y-6 rounded-2xl transition-colors",
        isWorkspaceDragOver && "ring-2 ring-emerald-500 ring-offset-2"
      )}
      onDragOver={(e) => {
        e.preventDefault();
        setIsWorkspaceDragOver(true);
      }}
      onDragLeave={() => setIsWorkspaceDragOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setIsWorkspaceDragOver(false);
        const dropped = Array.from(e.dataTransfer.files || []);
        if (dropped.length > 0) addFiles(dropped);
      }}
    >
      {validationNotice && (
        <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/40 dark:text-amber-200">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{validationNotice}</span>
        </div>
      )}

      {items.length === 0 ? (
        <Dropzone
          onFilesSelected={addFiles}
          accept="application/pdf"
          multiple
          maxFiles={maxFiles}
          maxSizeMB={maxSizeMB}
        />
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          {/* File Queue */}
          <div className="space-y-4 lg:col-span-2">
            <Card>
              <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 pb-3">
                <CardTitle className="text-base">
                  PDF Queue ({items.length}/{maxFiles})
                </CardTitle>
                <div className="flex items-center gap-2">
                  <input
                    ref={addMoreInputRef}
                    type="file"
                    accept="application/pdf"
                    multiple
                    className="hidden"
                    onChange={(e) => {
                      const picked = Array.from(e.target.files || []);
                      if (picked.length > 0) addFiles(picked);
                      e.target.value = "";
                    }}
                  />
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={isProcessingBatch || items.length >= maxFiles}
                    onClick={() => addMoreInputRef.current?.click()}
                  >
                    <Plus className="mr-1.5 h-4 w-4" />
                    Add More
                  </Button>
                  <Button size="sm" variant="ghost" disabled={isProcessingBatch} onClick={clearAll}>
                    <Trash2 className="mr-1.5 h-4 w-4" />
                    Clear All
                  </Button>
                </div>
              </CardHeader>
              <CardContent className="space-y-3">
                {isProcessingBatch && (
                  <div className="space-y-1.5 rounded-lg bg-slate-50 p-3 dark:bg-slate-900">
                    <div className="flex justify-between text-xs font-medium text-slate-600 dark:text-slate-300">
                      <span>Batch OCR Progress</span>
                      <span>{totalProgress}%</span>
                    </div>
                    <Progress value={totalProgress} />
                  </div>
                )}

                <div className="divide-y divide-slate-200 rounded-xl border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
                  {items.map((item) => (
                    <div key={item.id} className="space-y-2 p-3">
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex min-w-0 items-center gap-2.5">
                          <FileText className="h-5 w-5 shrink-0 text-rose-600" />
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">
                              {item.file.name}
                            </p>
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                              {formatBytes(item.file.size)}
                              {item.pageCount ? ` · ${item.pageCount} page${item.pageCount > 1 ? "s" : ""}` : ""} ·{" "}
                              {item.error || item.stage}
                            </p>
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-2">
                          <Badge
                            variant={
                              item.stage === "Completed"
                                ? "default"
                                : item.stage === "Failed"
                                  ? "destructive"
                                  : "secondary"
                            }
                          >
                            {item.stage}
                          </Badge>
                          <Button
                            size="icon"
                            variant="ghost"
                            aria-label={`Remove ${item.file.name}`}
                            disabled={isProcessingBatch}
                            onClick={() => removeItem(item.id)}
                          >
                            <Trash2 className="h-4 w-4 text-slate-500" />
                          </Button>
                        </div>
                      </div>

                      {item.stage !== "Waiting" && item.stage !== "Failed" && item.progress < 100 && (
                        <Progress value={item.progress} className="h-1.5" />
                      )}
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Right OCR Settings Panel */}
          <div className="space-y-4">
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="flex items-center gap-2 text-base">
                  <ScanText className="h-4 w-4 text-emerald-600" />
                  OCR Processing Mode
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4 text-sm">
                {/* Standard OCR (FREE) */}
                <button
                  type="button"
                  onClick={() => setOcrTier("standard")}
                  className={cn(
                    "w-full rounded-xl border p-3.5 text-left transition-all",
                    ocrTier === "standard"
                      ? "border-emerald-600 bg-emerald-50/60 ring-1 ring-emerald-600 dark:bg-emerald-950/30"
                      : "border-slate-200 hover:border-slate-300 dark:border-slate-800"
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-900 dark:text-slate-100">Standard OCR</span>
                    <Badge variant="outline" className="text-[10px] font-mono">
                      FREE
                    </Badge>
                  </div>
                  <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                    Fast Tesseract OCR for clean scans. Auto-detects scanned pages, corrects basic rotation, and adds an invisible searchable text layer.
                  </p>
                </button>

                {/* Advanced OCR (PREMIUM) */}
                <button
                  type="button"
                  onClick={() => setOcrTier("advanced")}
                  className={cn(
                    "w-full rounded-xl border p-3.5 text-left transition-all",
                    ocrTier === "advanced"
                      ? "border-purple-600 bg-purple-50/60 ring-1 ring-purple-600 dark:bg-purple-950/30"
                      : "border-slate-200 hover:border-slate-300 dark:border-slate-800"
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-900 dark:text-slate-100">Advanced OCR</span>
                    <Badge className="gap-1 bg-purple-600 text-[10px] font-mono text-white hover:bg-purple-600">
                      {advancedLocked ? <Lock className="h-2.5 w-2.5" /> : <Sparkles className="h-2.5 w-2.5" />}
                      PREMIUM
                    </Badge>
                  </div>
                  <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                    Enhanced pipeline with deskewing, noise removal, background cleanup, adaptive contrast enhancement, and higher-DPI recognition for faded or skewed scans.
                  </p>
                </button>

                {ocrTier === "advanced" && advancedLocked && (
                  <div className="flex flex-col gap-2 rounded-lg border border-purple-200 bg-purple-50 p-3 text-xs text-purple-900 dark:border-purple-900/50 dark:bg-purple-950/40 dark:text-purple-200">
                    <span>Advanced OCR is available with an active Pro subscription.</span>
                    <Link href="/pricing" className="font-semibold text-purple-700 hover:underline dark:text-purple-300">
                      Upgrade to Pro →
                    </Link>
                  </div>
                )}

                {/* Installed Server Languages */}
                <div className="space-y-2">
                  <div className="flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-300">
                    <Languages className="h-3.5 w-3.5" />
                    <span>Document Language(s)</span>
                  </div>
                  {availableLanguages.length > 0 ? (
                    <div className="flex flex-wrap gap-1.5">
                      {availableLanguages.map((lang) => {
                        const active = selectedLanguages.includes(lang.code);
                        return (
                          <button
                            key={lang.code}
                            type="button"
                            onClick={() => toggleLanguage(lang.code)}
                            className={cn(
                              "rounded-md border px-2.5 py-1 text-xs font-medium transition-colors",
                              active
                                ? "border-emerald-600 bg-emerald-600 text-white"
                                : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                            )}
                          >
                            {lang.label}
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <p className="rounded-lg border border-slate-200 bg-slate-50 p-2 text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-900">
                      {languagesLoaded
                        ? "No Tesseract language models detected on server."
                        : "Loading installed server languages..."}
                    </p>
                  )}
                </div>

                {/* Force OCR All Pages */}
                <label className="flex items-start gap-2.5 rounded-lg border border-slate-200 p-2.5 text-xs text-slate-700 dark:border-slate-800 dark:text-slate-300">
                  <input
                    type="checkbox"
                    checked={forceOcr}
                    onChange={(e) => setForceOcr(e.target.checked)}
                    className="mt-0.5 h-4 w-4 rounded border-slate-300 text-emerald-600"
                  />
                  <span>
                    <strong className="block font-medium text-slate-900 dark:text-slate-100">
                      Force OCR on all pages
                    </strong>
                    By default, pages that already contain selectable text are preserved untouched.
                  </span>
                </label>

                <Button
                  className="w-full"
                  size="lg"
                  disabled={isProcessingBatch || items.length === 0 || (ocrTier === "advanced" && advancedLocked)}
                  onClick={() => runBatch(false)}
                >
                  {isProcessingBatch ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      Running OCR ({totalProgress}%)...
                    </>
                  ) : (
                    `Run ${ocrTier === "advanced" ? "Advanced" : "Standard"} OCR (${items.length})`
                  )}
                </Button>

                <div className="flex items-start gap-2 rounded-lg bg-slate-50 p-2.5 text-xs text-slate-500 dark:bg-slate-900 dark:text-slate-400">
                  <Shield className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                  <span>
                    Original scanned pages are preserved visually with an invisible searchable text layer.
                  </span>
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      )}
    </div>
  );
}
