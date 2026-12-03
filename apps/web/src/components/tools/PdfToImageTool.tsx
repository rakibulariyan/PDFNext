"use client";

import React, { useRef, useState } from "react";
import {
  FileText,
  Download,
  Loader2,
  AlertCircle,
  Plus,
  Trash2,
  RefreshCw,
  Archive,
  ShieldCheck,
  Images,
  Image as ImageIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { Dropzone } from "./Dropzone";
import { ProcessingResultScreen } from "./ProcessingResultScreen";
import { cn, formatBytes } from "@/lib/utils";
import {
  renderPdfFileToImages,
  validatePdfSignature,
  type DpiOption,
  type OutputImageFormat,
  type PageSelectionMode,
  type PdfToImageSettings,
  type RenderedImageOutput,
} from "@/lib/pdf-to-image";
import { createZipBlob } from "@/lib/zip";

type PdfStage = "Waiting" | "Rendering" | "Completed" | "Failed";

interface BatchPdfItem {
  id: string;
  file: File;
  pageCount?: number;
  stage: PdfStage;
  progress: number;
  outputs: RenderedImageOutput[];
  error?: string;
}

export interface PdfToImageToolProps {
  format?: OutputImageFormat;
}

const MAX_FILES = 20;
const MAX_SIZE_MB = 50;

export function PdfToImageTool({ format = "jpg" }: PdfToImageToolProps) {
  const formatUpper = format.toUpperCase();
  const resolvedSlug = format === "png" ? "pdf-to-png" : "pdf-to-jpg";

  const [items, setItems] = useState<BatchPdfItem[]>([]);
  const [outputMode, setOutputMode] = useState<"zip" | "individual">("zip");
  const [settings, setSettings] = useState<PdfToImageSettings>({
    dpi: 150,
    jpgQuality: 92,
    pngTransparent: false,
    pageMode: "all",
    pageSpec: "1-3",
  });

  const [isProcessing, setIsProcessing] = useState(false);
  const [showResultScreen, setShowResultScreen] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isWorkspaceDragOver, setIsWorkspaceDragOver] = useState(false);

  const addMoreInputRef = useRef<HTMLInputElement>(null);

  const addFiles = async (incoming: File[]) => {
    setErrorMessage(null);
    setShowResultScreen(false);
    const maxBytes = MAX_SIZE_MB * 1024 * 1024;
    const notices: string[] = [];
    let dupCount = 0;

    const existingKeys = new Set(
      items.map((i) => `${i.file.name}::${i.file.size}::${i.file.lastModified}`)
    );
    const additions: BatchPdfItem[] = [];

    for (const file of incoming) {
      if (items.length + additions.length >= MAX_FILES) {
        notices.push(`Maximum ${MAX_FILES} PDFs allowed per batch.`);
        break;
      }
      const isPdf =
        file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");
      if (!isPdf) {
        notices.push(`"${file.name}" is not a PDF file.`);
        continue;
      }
      if (file.size > maxBytes) {
        notices.push(`"${file.name}" exceeds ${MAX_SIZE_MB} MB limit.`);
        continue;
      }
      const key = `${file.name}::${file.size}::${file.lastModified}`;
      if (existingKeys.has(key)) {
        dupCount += 1;
        continue;
      }
      existingKeys.add(key);

      const head = new Uint8Array(await file.slice(0, 8).arrayBuffer());
      if (!validatePdfSignature(head)) {
        notices.push(`"${file.name}" failed %PDF- signature validation.`);
        continue;
      }

      let pageCount: number | undefined;
      try {
        const pdfjsLib = await import("pdfjs-dist");
        pdfjsLib.GlobalWorkerOptions.workerSrc = `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/${pdfjsLib.version}/pdf.worker.min.js`;
        const doc = await pdfjsLib.getDocument({ data: await file.arrayBuffer() }).promise;
        pageCount = doc.numPages;
      } catch {
        // Handled during render if encrypted or damaged
      }

      additions.push({
        id: `${file.name}-${Date.now()}-${Math.random()}`,
        file,
        pageCount,
        stage: "Waiting",
        progress: 0,
        outputs: [],
      });
    }

    if (dupCount > 0) {
      notices.push(`Skipped ${dupCount} duplicate ${dupCount === 1 ? "PDF" : "PDFs"}.`);
    }
    if (notices.length > 0) {
      setErrorMessage(notices.join(" "));
    }
    if (additions.length > 0) {
      setItems((prev) => [...prev, ...additions]);
    }
  };

  const removeItem = (id: string) => {
    setItems((prev) => {
      const target = prev.find((i) => i.id === id);
      target?.outputs.forEach((o) => URL.revokeObjectURL(o.dataUrl));
      return prev.filter((i) => i.id !== id);
    });
  };

  const clearAll = () => {
    items.forEach((item) => item.outputs.forEach((o) => URL.revokeObjectURL(o.dataUrl)));
    setItems([]);
    setShowResultScreen(false);
    setErrorMessage(null);
  };

  const handleConvert = async (retryIds?: string[]) => {
    if (items.length === 0) return;
    setIsProcessing(true);
    setErrorMessage(null);

    const targets = retryIds
      ? items.filter((i) => retryIds.includes(i.id))
      : items.filter((i) => i.stage !== "Completed");

    for (const item of targets) {
      item.outputs.forEach((o) => URL.revokeObjectURL(o.dataUrl));
      setItems((prev) =>
        prev.map((x) =>
          x.id === item.id ? { ...x, stage: "Rendering", progress: 5, outputs: [], error: undefined } : x
        )
      );

      try {
        const res = await renderPdfFileToImages(
          item.file,
          format,
          settings,
          (done, total) => {
            const pct = Math.round(10 + (done / Math.max(total, 1)) * 90);
            setItems((prev) =>
              prev.map((x) => (x.id === item.id ? { ...x, progress: pct } : x))
            );
          }
        );

        setItems((prev) =>
          prev.map((x) =>
            x.id === item.id
              ? {
                  ...x,
                  pageCount: res.totalPages,
                  stage: "Completed",
                  progress: 100,
                  outputs: res.outputs,
                  error: undefined,
                }
              : x
          )
        );
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : "Failed to render PDF.";
        setItems((prev) =>
          prev.map((x) =>
            x.id === item.id ? { ...x, stage: "Failed", progress: 0, error: msg } : x
          )
        );
      }
    }

    setIsProcessing(false);
    setShowResultScreen(true);
  };

  const allOutputs = items.flatMap((i) => i.outputs);
  const completedPdfs = items.filter((i) => i.stage === "Completed" && i.outputs.length > 0);
  const failedPdfs = items.filter((i) => i.stage === "Failed");
  const totalBytes = items.reduce((s, i) => s + i.file.size, 0);
  const overallProgress =
    items.length === 0
      ? 0
      : Math.round(items.reduce((s, i) => s + i.progress, 0) / items.length);

  const handleDownloadAllZip = () => {
    if (allOutputs.length < 2) return;
    const useFolders = completedPdfs.length > 1;
    const entries = completedPdfs.flatMap((pdfItem) =>
      pdfItem.outputs.map((out) => ({
        name: useFolders ? `${out.folderName}/${out.fileName}` : out.fileName,
        data: out.bytes,
      }))
    );

    const zipBlob = createZipBlob(entries);
    const url = URL.createObjectURL(zipBlob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `PDFNext_pdf_to_${format}_images.zip`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  };

  // Global Result UI
  if (showResultScreen && !isProcessing && allOutputs.length > 0) {
    const isSingleOutput = allOutputs.length === 1;
    const single = allOutputs[0];

    return (
      <ProcessingResultScreen
        title={
          isSingleOutput
            ? `PDF Page Converted to ${formatUpper}`
            : `${allOutputs.length} ${formatUpper} Images Ready`
        }
        statusDescription={
          isSingleOutput
            ? `Rendered page ${single.pageNumber} (${single.width}Ã—${single.height}px) at ${settings.dpi} DPI locally in your browser.`
            : `Rendered ${allOutputs.length} pages across ${completedPdfs.length} PDF${completedPdfs.length === 1 ? "" : "s"} at ${settings.dpi} DPI.`
        }
        downloadUrl={single.dataUrl}
        downloadFileName={
          isSingleOutput
            ? single.fileName
            : `PDFNext_pdf_to_${format}_images.zip`
        }
        downloadButtonLabel={
          isSingleOutput
            ? `Download ${formatUpper}`
            : `Download All as ZIP (${allOutputs.length})`
        }
        onPrimaryDownload={isSingleOutput ? undefined : handleDownloadAllZip}
        fileSize={
          isSingleOutput
            ? single.bytes.length
            : allOutputs.reduce((s, o) => s + o.bytes.length, 0)
        }
        pageCount={allOutputs.length}
        toolSlug={resolvedSlug}
        onStartOver={clearAll}
        onContinueEditing={() => setShowResultScreen(false)}
        secondaryActions={
          failedPdfs.length > 0 ? (
            <Button
              type="button"
              variant="outline"
              size="lg"
              onClick={() => handleConvert(failedPdfs.map((f) => f.id))}
              className="h-11 px-4 text-xs font-medium gap-1.5 rounded-xl"
            >
              <RefreshCw className="size-4" />
              <span>Retry Failed ({failedPdfs.length})</span>
            </Button>
          ) : undefined
        }
        customPreviewSlot={
          <div className="flex flex-col gap-4">
            {items.map((pdfItem) => (
              <Card key={pdfItem.id} className="border shadow-sm">
                <CardHeader className="pb-3 border-b flex flex-row items-center justify-between gap-2">
                  <div className="min-w-0">
                    <CardTitle className="text-sm font-semibold truncate">
                      {pdfItem.file.name}
                    </CardTitle>
                    <p className="text-xs text-muted-foreground">
                      {pdfItem.stage}
                      {pdfItem.outputs.length > 0
                        ? ` â€¢ ${pdfItem.outputs.length} ${formatUpper} ${pdfItem.outputs.length === 1 ? "image" : "images"}`
                        : ""}
                      {pdfItem.error ? ` â€” ${pdfItem.error}` : ""}
                    </p>
                  </div>
                  {pdfItem.stage === "Failed" && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => handleConvert([pdfItem.id])}
                      className="h-8 text-xs gap-1"
                    >
                      <RefreshCw className="size-3.5" />
                      <span>Retry</span>
                    </Button>
                  )}
                </CardHeader>

                {pdfItem.outputs.length > 0 && (
                  <CardContent className="p-4">
                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3.5">
                      {pdfItem.outputs.map((out) => (
                        <div
                          key={out.fileName}
                          className="flex flex-col rounded-lg border bg-card p-2.5 shadow-2xs"
                        >
                          <div className="aspect-[3/4] w-full rounded bg-slate-100 dark:bg-slate-900 border overflow-hidden mb-2 flex items-center justify-center">
                            <img
                              src={out.dataUrl}
                              alt={out.fileName}
                              className="w-full h-full object-contain"
                            />
                          </div>
                          <span className="text-[11px] font-medium truncate mb-1">
                            {out.fileName}
                          </span>
                          <span className="text-[10px] text-muted-foreground mb-2">
                            {out.width}Ã—{out.height}px â€¢ {formatBytes(out.bytes.length)}
                          </span>
                          <Button size="sm" variant="outline" className="h-7 text-xs w-full" asChild>
                            <a href={out.dataUrl} download={out.fileName}>
                              <Download className="size-3 mr-1" />
                              Download {formatUpper}
                            </a>
                          </Button>
                        </div>
                      ))}
                    </div>
                  </CardContent>
                )}
              </Card>
            ))}
          </div>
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
        {errorMessage && (
          <div className="flex items-center gap-2 p-3 text-xs text-destructive bg-destructive/10 rounded-xl border border-destructive/20">
            <AlertCircle className="size-4 shrink-0" />
            <span>{errorMessage}</span>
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
            Drop PDFs to add to batch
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
        {/* Left: PDF Queue */}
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
                  disabled={isProcessing || items.length >= MAX_FILES}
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
                  disabled={isProcessing}
                  onClick={clearAll}
                  className="text-xs h-8 text-muted-foreground hover:text-destructive"
                >
                  Clear All
                </Button>
              </div>
            </CardHeader>

            <CardContent className="p-4 flex flex-col gap-3">
              {errorMessage && (
                <div className="flex items-center gap-2 p-3 text-xs text-destructive bg-destructive/10 rounded-lg border border-destructive/20">
                  <AlertCircle className="size-4 shrink-0" />
                  <span>{errorMessage}</span>
                </div>
              )}

              {isProcessing && (
                <div className="p-3 rounded-xl border bg-muted/20 flex flex-col gap-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-foreground">
                      Rendering PDFs to {formatUpper}...
                    </span>
                    <span className="font-mono font-semibold">{overallProgress}%</span>
                  </div>
                  <Progress value={overallProgress} className="h-2" />
                </div>
              )}

              <div className="divide-y rounded-xl border bg-card">
                {items.map((item) => (
                  <div key={item.id} className="p-3.5 flex flex-col gap-2">
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-9 h-9 rounded-lg bg-amber-50 dark:bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                          <FileText className="size-4" />
                        </div>
                        <div className="flex flex-col min-w-0">
                          <span className="text-sm font-semibold truncate">
                            {item.file.name}
                          </span>
                          <span className="text-xs text-muted-foreground">
                            {formatBytes(item.file.size)}
                            {item.pageCount ? ` â€¢ ${item.pageCount} ${item.pageCount === 1 ? "page" : "pages"}` : ""}
                            {` â€¢ ${item.stage}`}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {item.stage === "Failed" && (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={isProcessing}
                            onClick={() => handleConvert([item.id])}
                            className="h-8 text-xs gap-1"
                          >
                            <RefreshCw className="size-3.5" />
                            <span>Retry</span>
                          </Button>
                        )}
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          disabled={isProcessing}
                          onClick={() => removeItem(item.id)}
                          aria-label={`Remove ${item.file.name}`}
                          className="size-8 text-muted-foreground hover:text-destructive"
                        >
                          <Trash2 className="size-3.5" />
                        </Button>
                      </div>
                    </div>

                    {item.stage === "Rendering" && (
                      <Progress value={item.progress} className="h-1.5" />
                    )}

                    {item.error && (
                      <p className="text-xs text-destructive bg-destructive/5 border border-destructive/15 rounded-md px-2.5 py-1.5">
                        {item.error}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Right: Settings Panel */}
        <div className="lg:col-span-4 flex flex-col gap-4">
          <Card className="border shadow-sm">
            <CardHeader className="pb-3 border-b">
              <CardTitle className="text-sm font-semibold">
                PDF to {formatUpper} Settings
              </CardTitle>
            </CardHeader>
            <CardContent className="p-4 flex flex-col gap-4">
              {/* Page Selection */}
              <div className="flex flex-col gap-2">
                <Label htmlFor="page-mode" className="text-xs font-semibold">
                  Page Selection
                </Label>
                <select
                  id="page-mode"
                  value={settings.pageMode}
                  disabled={isProcessing}
                  onChange={(e) =>
                    setSettings((s) => ({
                      ...s,
                      pageMode: e.target.value as PageSelectionMode,
                    }))
                  }
                  className="flex h-8 rounded-md border border-input bg-background px-2.5 text-xs"
                >
                  <option value="all">All Pages</option>
                  <option value="range">Specific Page Range</option>
                  <option value="individual">Selected Individual Pages</option>
                </select>

                {settings.pageMode !== "all" && (
                  <Input
                    value={settings.pageSpec}
                    disabled={isProcessing}
                    onChange={(e) =>
                      setSettings((s) => ({ ...s, pageSpec: e.target.value }))
                    }
                    placeholder={
                      settings.pageMode === "range" ? "e.g. 1-5" : "e.g. 1, 3, 5"
                    }
                    className="h-8 text-xs"
                  />
                )}
              </div>

              {/* Resolution */}
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="dpi-select" className="text-xs font-semibold">
                  Image Resolution (DPI)
                </Label>
                <select
                  id="dpi-select"
                  value={settings.dpi}
                  disabled={isProcessing}
                  onChange={(e) =>
                    setSettings((s) => ({
                      ...s,
                      dpi: Number(e.target.value) as DpiOption,
                    }))
                  }
                  className="flex h-8 rounded-md border border-input bg-background px-2.5 text-xs"
                >
                  <option value={72}>72 DPI (Screen / Fast)</option>
                  <option value={150}>150 DPI (Standard Recommended)</option>
                  <option value={200}>200 DPI (Sharp Text)</option>
                  <option value={300}>300 DPI (High-Res Print)</option>
                  <option value={600}>600 DPI (Ultra High-Res)</option>
                </select>
              </div>

              {/* Format-specific settings */}
              {format === "jpg" ? (
                <div className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="jpg-quality" className="text-xs font-semibold">
                      JPG Quality
                    </Label>
                    <span className="text-xs font-mono font-semibold">
                      {settings.jpgQuality}%
                    </span>
                  </div>
                  <input
                    id="jpg-quality"
                    type="range"
                    min={60}
                    max={100}
                    step={2}
                    value={settings.jpgQuality}
                    disabled={isProcessing}
                    onChange={(e) =>
                      setSettings((s) => ({
                        ...s,
                        jpgQuality: Number(e.target.value),
                      }))
                    }
                    className="w-full accent-blue-600"
                  />
                  <p className="text-[11px] text-muted-foreground">
                    Renders with crisp white background for transparent areas.
                  </p>
                </div>
              ) : (
                <div className="flex items-center justify-between gap-2 p-2.5 rounded-lg border bg-muted/20">
                  <div className="flex flex-col">
                    <span className="text-xs font-semibold">Transparent Background</span>
                    <span className="text-[11px] text-muted-foreground">
                      Lossless PNG encoding
                    </span>
                  </div>
                  <input
                    type="checkbox"
                    checked={settings.pngTransparent}
                    disabled={isProcessing}
                    onChange={(e) =>
                      setSettings((s) => ({
                        ...s,
                        pngTransparent: e.target.checked,
                      }))
                    }
                    aria-label="Enable transparent PNG background"
                    className="size-4 accent-blue-600"
                  />
                </div>
              )}

              {/* Output Mode */}
              <div className="flex flex-col gap-2">
                <Label className="text-xs font-semibold">Output Mode</Label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={isProcessing}
                    onClick={() => setOutputMode("zip")}
                    className={cn(
                      "p-2.5 rounded-lg border text-left text-xs transition-all flex flex-col gap-0.5",
                      outputMode === "zip"
                        ? "border-blue-600 bg-blue-50/70 dark:bg-blue-500/10 ring-1 ring-blue-500/30"
                        : "border-border"
                    )}
                  >
                    <span className="font-semibold flex items-center gap-1">
                      <Archive className="size-3.5 text-blue-600" /> ZIP Archive
                    </span>
                    <span className="text-[10px] text-muted-foreground">
                      All images together
                    </span>
                  </button>
                  <button
                    type="button"
                    disabled={isProcessing}
                    onClick={() => setOutputMode("individual")}
                    className={cn(
                      "p-2.5 rounded-lg border text-left text-xs transition-all flex flex-col gap-0.5",
                      outputMode === "individual"
                        ? "border-blue-600 bg-blue-50/70 dark:bg-blue-500/10 ring-1 ring-blue-500/30"
                        : "border-border"
                    )}
                  >
                    <span className="font-semibold flex items-center gap-1">
                      <ImageIcon className="size-3.5 text-blue-600" /> Individual
                    </span>
                    <span className="text-[10px] text-muted-foreground">
                      One by one
                    </span>
                  </button>
                </div>
              </div>

              <div className="pt-2 border-t flex flex-col gap-3">
                <Button
                  type="button"
                  size="lg"
                  disabled={isProcessing || items.length === 0}
                  onClick={() => handleConvert()}
                  className="w-full h-11 text-sm font-semibold gap-2"
                >
                  {isProcessing ? (
                    <>
                      <Loader2 className="size-4 animate-spin" />
                      <span>Rendering...</span>
                    </>
                  ) : (
                    <>
                      <Images className="size-4" />
                      <span>Convert to {formatUpper}</span>
                    </>
                  )}
                </Button>

                <span className="text-[11px] text-muted-foreground flex items-center gap-1.5">
                  <ShieldCheck className="size-3.5 text-emerald-600 shrink-0" />
                  100% local browser rendering â€¢ Zero server upload.
                </span>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
