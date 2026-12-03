"use client";

import React, { useRef, useState } from "react";
import {
  FileSpreadsheet,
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

export interface ExcelConversionToolProps {
  toolSlug: "excel-to-pdf" | "pdf-to-excel";
  toolName: string;
  maxFiles?: number;
  maxSizeMB?: number;
}

function mapStage(progress: number): FileStage {
  if (progress < 30) return "Analyzing";
  if (progress < 85) return "Converting";
  if (progress < 100) return "Validating";
  return "Completed";
}

export function ExcelConversionTool({
  toolSlug,
  toolName,
  maxFiles = 20,
  maxSizeMB = 40,
}: ExcelConversionToolProps) {
  const isExcelToPdf = toolSlug === "excel-to-pdf";
  const accept = isExcelToPdf
    ? ".xlsx,.xls,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel,text/csv"
    : ".pdf,application/pdf";
  const allowedExtensions = isExcelToPdf ? [".xlsx", ".xls", ".csv"] : [".pdf"];
  const outputExtension = isExcelToPdf ? ".pdf" : ".xlsx";
  const outputLabel = isExcelToPdf ? "PDF" : "XLSX";

  const [items, setItems] = useState<BatchItem[]>([]);
  const [isProcessingBatch, setIsProcessingBatch] = useState(false);
  const [isDownloadingZip, setIsDownloadingZip] = useState(false);
  const [showResultScreen, setShowResultScreen] = useState(false);
  const [singleResultFileName, setSingleResultFileName] = useState("");
  const [validationNotice, setValidationNotice] = useState<string | null>(null);
  const [isWorkspaceDragOver, setIsWorkspaceDragOver] = useState(false);

  // Excel -> PDF settings
  const [sheetScope, setSheetScope] = useState<"all" | "active" | "selected">("all");
  const [selectedSheets, setSelectedSheets] = useState("");
  const [orientation, setOrientation] = useState<"original" | "portrait" | "landscape">("original");
  const [pageSize, setPageSize] = useState<"original" | "A4" | "A3" | "Letter" | "Legal">("original");
  const [fitMode, setFitMode] = useState<"original" | "fit_columns" | "fit_page" | "custom">("original");
  const [scalePercent, setScalePercent] = useState(100);
  const [gridlines, setGridlines] = useState<"original" | "on" | "off">("original");
  const [repeatHeader, setRepeatHeader] = useState(true);
  const [marginPreset, setMarginPreset] = useState<"normal" | "narrow" | "wide">("normal");
  const [pageNumbers, setPageNumbers] = useState(false);

  // PDF -> Excel settings
  const [sheetMode, setSheetMode] = useState<"per_table" | "per_page" | "single">("per_table");
  const [ocrMode, setOcrMode] = useState<"auto" | "always" | "off">("auto");

  const addMoreInputRef = useRef<HTMLInputElement>(null);
  const apiUrl = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000/api/v1";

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
        const baseName = file.name.replace(/\.[^.]+$/, "") || "spreadsheet";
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
        errors.push(`Skipped ${dupCount} duplicate file(s).`);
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
    setValidationNotice(null);
  };

  const updateItem = (id: string, patch: Partial<BatchItem>) => {
    setItems((prev) => prev.map((it) => (it.id === id ? { ...it, ...patch } : it)));
  };

  const buildExcelSettings = () => {
    if (isExcelToPdf) {
      return {
        sheet_scope: sheetScope,
        selected_sheets: selectedSheets,
        orientation,
        page_size: pageSize,
        fit_mode: fitMode,
        scale_percent: scalePercent,
        gridlines,
        repeat_header: repeatHeader,
        margin_preset: marginPreset,
        page_numbers: pageNumbers,
      };
    }
    return {
      sheet_mode: sheetMode,
      ocr_mode: ocrMode,
    };
  };

  const processSingleItem = async (item: BatchItem): Promise<boolean> => {
    updateItem(item.id, { stage: "Uploading", progress: 10, error: undefined });
    try {
      const formData = new FormData();
      formData.append("file", item.file);
      formData.append("tool_slug", toolSlug);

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
          tool_slug: toolSlug,
          storage_path: uploadData.storage_path,
          original_name: uploadData.original_name,
          size_bytes: uploadData.size_bytes,
          excel_settings: buildExcelSettings(),
        }),
      });
      if (!jobRes.ok) {
        const err = await jobRes.json().catch(() => ({}));
        throw new Error(err.detail?.error?.message || "Could not start conversion job");
      }
      const { job_id } = await jobRes.json();
      updateItem(item.id, { jobId: job_id, stage: "Converting", progress: 40 });

      for (let attempt = 0; attempt < 90; attempt++) {
        await new Promise((r) => setTimeout(r, 1000));
        const statusRes = await fetch(`${apiUrl}/jobs/${job_id}`, {
          credentials: "include",
        });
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
          throw new Error(jobData.error_message || "Conversion failed");
        }
        const prog = Math.max(40, Math.min(95, Number(jobData.progress || 55)));
        updateItem(item.id, { stage: mapStage(prog), progress: prog });
      }
      throw new Error("Conversion timed out. Please try again.");
    } catch (err: any) {
      updateItem(item.id, {
        stage: "Failed",
        progress: 0,
        error: err?.message || "Conversion failed",
      });
      return false;
    }
  };

  const runBatch = async (onlyFailed = false) => {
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
      setSingleResultFileName(targets[0]?.outputName || `converted${outputExtension}`);
    }
    setShowResultScreen(true);
  };

  const completedItems = items.filter((it) => it.stage === "Completed" && it.downloadUrl);
  const failedItems = items.filter((it) => it.stage === "Failed");
  const totalProgress =
    items.length === 0
      ? 0
      : Math.round(items.reduce((acc, it) => acc + (it.stage === "Completed" ? 100 : it.progress), 0) / items.length);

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
      a.download = `${toolSlug}-batch.zip`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch {
      setValidationNotice("Could not create ZIP archive. You can still download files individually.");
    } finally {
      setIsDownloadingZip(false);
    }
  };

  if (showResultScreen) {
    const singleCompleted = items.length === 1 && completedItems.length === 1 ? completedItems[0] : null;
    const isMulti = completedItems.length > 1;

    return (
      <ProcessingResultScreen
        title={`${toolName} Completed`}
        statusDescription={
          singleCompleted
            ? `Converted "${singleCompleted.file.name}" into ${outputLabel} format.`
            : `${completedItems.length} of ${items.length} file(s) converted to ${outputLabel}.`
        }
        toolSlug={toolSlug}
        isServerProcessed
        downloadUrl={singleCompleted?.downloadUrl || "#"}
        downloadFileName={
          singleCompleted ? singleCompleted.outputName : singleResultFileName || `converted${outputExtension}`
        }
        downloadButtonLabel={
          singleCompleted
            ? `Download ${outputLabel}`
            : isMulti
              ? isDownloadingZip
                ? "Creating ZIP..."
                : `Download All as ZIP (${completedItems.length})`
              : `Download ${outputLabel}`
        }
        onPrimaryDownload={isMulti ? handleDownloadZip : undefined}
        onStartOver={clearAll}
        onContinueEditing={() => setShowResultScreen(false)}
        customPreviewSlot={
          <div className="space-y-3 text-left">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 dark:border-slate-800 dark:bg-slate-900">
              <div className="text-sm font-medium text-slate-800 dark:text-slate-100">
                {completedItems.length} of {items.length} file(s) converted to {outputLabel}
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
                      <Badge variant="secondary" className="shrink-0 text-xs">
                        {outputLabel}
                      </Badge>
                    </div>
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                      Source: {item.file.name} ({formatBytes(item.file.size)}) Â· {item.error || item.stage}
                    </p>
                  </div>

                  {item.stage === "Completed" && item.downloadUrl && (
                    <a
                      href={item.downloadUrl}
                      download={item.outputName}
                      className="inline-flex shrink-0 items-center justify-center rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-700"
                    >
                      <Download className="mr-1.5 h-3.5 w-3.5" />
                      Download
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
          accept={accept}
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
                  Files ({items.length}/{maxFiles})
                </CardTitle>
                <div className="flex items-center gap-2">
                  <input
                    ref={addMoreInputRef}
                    type="file"
                    accept={accept}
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
                    Add More Files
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
                      <span>Overall Batch Progress</span>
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
                          {isExcelToPdf ? (
                            <FileSpreadsheet className="h-5 w-5 shrink-0 text-emerald-600" />
                          ) : (
                            <FileText className="h-5 w-5 shrink-0 text-rose-600" />
                          )}
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">
                              {item.file.name}
                            </p>
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                              {formatBytes(item.file.size)} Â· {item.error || item.stage}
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

          {/* Right Settings Panel */}
          <div className="space-y-4">
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base">
                  {isExcelToPdf ? "Spreadsheet Print Settings" : "Table Extraction Settings"}
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4 text-sm">
                {isExcelToPdf ? (
                  <>
                    <div className="space-y-1.5">
                      <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                        Worksheets
                      </label>
                      <select
                        value={sheetScope}
                        onChange={(e) => setSheetScope(e.target.value as any)}
                        className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
                      >
                        <option value="all">All worksheets</option>
                        <option value="active">Active worksheet only</option>
                        <option value="selected">Selected worksheets</option>
                      </select>
                      {sheetScope === "selected" && (
                        <input
                          type="text"
                          value={selectedSheets}
                          onChange={(e) => setSelectedSheets(e.target.value)}
                          placeholder="e.g. Summary, Q1 Sales"
                          className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900"
                        />
                      )}
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div className="space-y-1.5">
                        <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                          Orientation
                        </label>
                        <select
                          value={orientation}
                          onChange={(e) => setOrientation(e.target.value as any)}
                          className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
                        >
                          <option value="original">Original</option>
                          <option value="portrait">Portrait</option>
                          <option value="landscape">Landscape</option>
                        </select>
                      </div>

                      <div className="space-y-1.5">
                        <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                          Page Size
                        </label>
                        <select
                          value={pageSize}
                          onChange={(e) => setPageSize(e.target.value as any)}
                          className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
                        >
                          <option value="original">Original</option>
                          <option value="A4">A4</option>
                          <option value="A3">A3</option>
                          <option value="Letter">Letter</option>
                          <option value="Legal">Legal</option>
                        </select>
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                        Scaling & Fit
                      </label>
                      <select
                        value={fitMode}
                        onChange={(e) => setFitMode(e.target.value as any)}
                        className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
                      >
                        <option value="original">Preserve original print settings</option>
                        <option value="fit_columns">Fit all columns on one page width</option>
                        <option value="fit_page">Fit entire sheet on one page</option>
                        <option value="custom">Custom scale (%)</option>
                      </select>
                      {fitMode === "custom" && (
                        <input
                          type="number"
                          min={10}
                          max={400}
                          value={scalePercent}
                          onChange={(e) => setScalePercent(Number(e.target.value) || 100)}
                          className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900"
                        />
                      )}
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div className="space-y-1.5">
                        <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                          Gridlines
                        </label>
                        <select
                          value={gridlines}
                          onChange={(e) => setGridlines(e.target.value as any)}
                          className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
                        >
                          <option value="original">Original</option>
                          <option value="on">Show</option>
                          <option value="off">Hide</option>
                        </select>
                      </div>

                      <div className="space-y-1.5">
                        <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                          Margins
                        </label>
                        <select
                          value={marginPreset}
                          onChange={(e) => setMarginPreset(e.target.value as any)}
                          className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
                        >
                          <option value="normal">Normal</option>
                          <option value="narrow">Narrow</option>
                          <option value="wide">Wide</option>
                        </select>
                      </div>
                    </div>

                    <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
                      <input
                        type="checkbox"
                        checked={repeatHeader}
                        onChange={(e) => setRepeatHeader(e.target.checked)}
                        className="h-4 w-4 rounded border-slate-300 text-emerald-600"
                      />
                      Repeat header row on printed pages
                    </label>

                    <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
                      <input
                        type="checkbox"
                        checked={pageNumbers}
                        onChange={(e) => setPageNumbers(e.target.checked)}
                        className="h-4 w-4 rounded border-slate-300 text-emerald-600"
                      />
                      Include page numbers in footer
                    </label>
                  </>
                ) : (
                  <>
                    <div className="space-y-1.5">
                      <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                        Worksheet Organization
                      </label>
                      <select
                        value={sheetMode}
                        onChange={(e) => setSheetMode(e.target.value as any)}
                        className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
                      >
                        <option value="per_table">Separate worksheet per table</option>
                        <option value="per_page">One worksheet per PDF page</option>
                        <option value="single">Combine all tables into one sheet</option>
                      </select>
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                        Scanned PDF Handling (OCR)
                      </label>
                      <select
                        value={ocrMode}
                        onChange={(e) => setOcrMode(e.target.value as any)}
                        className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
                      >
                        <option value="auto">Auto-detect scanned pages</option>
                        <option value="always">Force OCR on all pages</option>
                        <option value="off">Text & vector tables only</option>
                      </select>
                    </div>
                  </>
                )}

                <Button
                  className="w-full"
                  size="lg"
                  disabled={isProcessingBatch || items.length === 0}
                  onClick={() => runBatch(false)}
                >
                  {isProcessingBatch ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      Converting ({totalProgress}%)...
                    </>
                  ) : (
                    `Convert ${items.length} File${items.length > 1 ? "s" : ""} to ${outputLabel}`
                  )}
                </Button>

                <div className="flex items-start gap-2 rounded-lg bg-slate-50 p-2.5 text-xs text-slate-500 dark:bg-slate-900 dark:text-slate-400">
                  <Shield className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                  <span>
                    Processed securely on PDFNext servers. Files are validated and automatically deleted after expiration.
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
