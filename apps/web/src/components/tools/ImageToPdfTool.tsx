"use client";

import React, { useRef, useState } from "react";
import { PDFDocument } from "pdf-lib";
import {
  ArrowUp,
  ArrowDown,
  Trash2,
  Download,
  Loader2,
  AlertCircle,
  FileCheck,
  Plus,
  RefreshCw,
  Archive,
  GripVertical,
  ShieldCheck,
  Layers,
  Files,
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
  appendImagePageToPdf,
  buildSingleImagePdf,
  validateImageSignature,
  type ImageFormatVariant,
  type ImagePdfSettings,
  type MarginOption,
  type OrientationOption,
  type PageSizeOption,
  type PlacementOption,
  type PngBackgroundOption,
} from "@/lib/image-to-pdf";
import { createZipBlob } from "@/lib/zip";

type ProcessStage =
  | "Waiting"
  | "Validating images"
  | "Processing images"
  | "Generating PDF"
  | "Creating ZIP"
  | "Completed"
  | "Failed";

interface ImageItem {
  id: string;
  file: File;
  previewUrl: string;
  width?: number;
  height?: number;
  outputName: string;
  stage: ProcessStage;
  pdfUrl?: string;
  pdfBytes?: Uint8Array;
  error?: string;
}

export interface ImageToPdfToolProps {
  variant?: ImageFormatVariant;
  toolSlug?: string;
}

const MAX_FILES = 30;
const MAX_SIZE_MB = 30;

function readImageDimensions(file: File): Promise<{ width: number; height: number } | undefined> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve({ width: img.naturalWidth, height: img.naturalHeight });
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(undefined);
    };
    img.src = url;
  });
}

export function ImageToPdfTool({ variant = "jpg", toolSlug }: ImageToPdfToolProps) {
  const resolvedSlug = toolSlug || (variant === "png" ? "png-to-pdf" : "jpg-to-pdf");
  const acceptStr = variant === "png" ? "image/png,.png" : "image/jpeg,.jpg,.jpeg";
  const formatLabel = variant === "png" ? "PNG" : "JPG";

  const [images, setImages] = useState<ImageItem[]>([]);
  const [outputMode, setOutputMode] = useState<"combine" | "separate">("combine");
  const [settings, setSettings] = useState<ImagePdfSettings>({
    pageSize: "a4",
    customWidthMm: 210,
    customHeightMm: 297,
    orientation: "auto",
    placement: "fit",
    margin: "small",
    customMarginPt: 20,
    pngBackground: "transparent",
  });

  const [isProcessing, setIsProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [statusStage, setStatusStage] = useState<ProcessStage>("Waiting");
  const [statusMessage, setStatusMessage] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Combined output state
  const [combinedUrl, setCombinedUrl] = useState<string | null>(null);
  const [combinedBuffer, setCombinedBuffer] = useState<ArrayBuffer | null>(null);
  const [combinedSizeBytes, setCombinedSizeBytes] = useState<number | undefined>(undefined);
  const [combinedFileName, setCombinedFileName] = useState("combined-images.pdf");

  // Result screen toggle
  const [showResultScreen, setShowResultScreen] = useState(false);

  // Drag-and-drop reordering & workspace drop
  const [draggedIdx, setDraggedIdx] = useState<number | null>(null);
  const [dragOverIdx, setDragOverIdx] = useState<number | null>(null);
  const [isWorkspaceDragOver, setIsWorkspaceDragOver] = useState(false);

  const addMoreInputRef = useRef<HTMLInputElement>(null);

  const handleImagesSelected = async (files: File[]) => {
    setErrorMessage(null);
    setShowResultScreen(false);
    const maxBytes = MAX_SIZE_MB * 1024 * 1024;
    const notices: string[] = [];
    let dupCount = 0;

    const existingKeys = new Set(
      images.map((i) => `${i.file.name}::${i.file.size}::${i.file.lastModified}`)
    );
    const additions: ImageItem[] = [];

    for (const file of files) {
      if (images.length + additions.length >= MAX_FILES) {
        notices.push(`Maximum ${MAX_FILES} images allowed per batch.`);
        break;
      }
      const lower = file.name.toLowerCase();
      const validExt =
        variant === "png"
          ? lower.endsWith(".png") || file.type === "image/png"
          : lower.endsWith(".jpg") || lower.endsWith(".jpeg") || file.type === "image/jpeg";

      if (!validExt) {
        notices.push(`"${file.name}" is not a valid ${formatLabel} image.`);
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

      // Validate magic bytes early
      const head = new Uint8Array(await file.slice(0, 16).arrayBuffer());
      if (!validateImageSignature(head, variant)) {
        notices.push(`"${file.name}" failed ${formatLabel} signature validation.`);
        continue;
      }

      const dims = await readImageDimensions(file);
      const base = file.name.replace(/\.[^.]+$/, "") || "image";
      additions.push({
        id: `${file.name}-${Date.now()}-${Math.random()}`,
        file,
        previewUrl: URL.createObjectURL(file),
        width: dims?.width,
        height: dims?.height,
        outputName: `${base}.pdf`,
        stage: "Waiting",
      });
    }

    if (dupCount > 0) {
      notices.push(`Skipped ${dupCount} duplicate ${dupCount === 1 ? "image" : "images"}.`);
    }
    if (notices.length > 0) {
      setErrorMessage(notices.join(" "));
    }
    if (additions.length > 0) {
      setImages((prev) => [...prev, ...additions]);
    }
  };

  const moveImage = (from: number, to: number) => {
    if (to < 0 || to >= images.length || from === to) return;
    setImages((prev) => {
      const updated = [...prev];
      const [item] = updated.splice(from, 1);
      updated.splice(to, 0, item);
      return updated;
    });
  };

  const removeImage = (id: string) => {
    setImages((prev) => {
      const target = prev.find((i) => i.id === id);
      if (target?.previewUrl) URL.revokeObjectURL(target.previewUrl);
      if (target?.pdfUrl) URL.revokeObjectURL(target.pdfUrl);
      return prev.filter((i) => i.id !== id);
    });
  };

  const clearAll = () => {
    images.forEach((img) => {
      if (img.previewUrl) URL.revokeObjectURL(img.previewUrl);
      if (img.pdfUrl) URL.revokeObjectURL(img.pdfUrl);
    });
    if (combinedUrl) URL.revokeObjectURL(combinedUrl);
    setImages([]);
    setCombinedUrl(null);
    setCombinedBuffer(null);
    setCombinedSizeBytes(undefined);
    setShowResultScreen(false);
    setErrorMessage(null);
    setProgress(0);
    setStatusStage("Waiting");
  };

  const handleConvert = async (retryIds?: string[]) => {
    if (images.length === 0) return;

    setIsProcessing(true);
    setErrorMessage(null);
    setStatusStage("Validating images");
    setStatusMessage("Validating image signatures and dimensions...");
    setProgress(5);

    try {
      const effectiveMode = images.length === 1 ? "separate" : outputMode;

      if (effectiveMode === "combine") {
        if (combinedUrl) URL.revokeObjectURL(combinedUrl);
        const doc = await PDFDocument.create();
        const total = images.length;

        setStatusStage("Processing images");
        for (let i = 0; i < total; i++) {
          const item = images[i];
          setStatusMessage(`Embedding image ${i + 1} of ${total}: ${item.file.name}`);
          const bytes = new Uint8Array(await item.file.arrayBuffer());
          await appendImagePageToPdf(doc, bytes, variant, settings);
          setProgress(Math.round(10 + ((i + 1) / total) * 75));
        }

        setStatusStage("Generating PDF");
        setStatusMessage("Generating combined PDF...");
        const pdfBytes = await doc.save();
        const rawBuf = pdfBytes.buffer.slice(
          pdfBytes.byteOffset,
          pdfBytes.byteOffset + pdfBytes.byteLength
        ) as ArrayBuffer;
        const blob = new Blob([rawBuf], { type: "application/pdf" });
        const url = URL.createObjectURL(blob);

        setCombinedBuffer(rawBuf);
        setCombinedSizeBytes(blob.size);
        setCombinedUrl(url);
        setCombinedFileName("combined-images.pdf");
        setImages((prev) => prev.map((img) => ({ ...img, stage: "Completed", error: undefined })));
        setStatusStage("Completed");
        setProgress(100);
        setShowResultScreen(true);
      } else {
        // Separate mode: 1 PDF per image
        const targets = retryIds
          ? images.filter((i) => retryIds.includes(i.id))
          : images.filter((i) => i.stage !== "Completed");

        let doneCount = 0;
        const total = Math.max(targets.length, 1);

        setStatusStage("Processing images");
        for (const item of targets) {
          setStatusMessage(`Converting ${item.file.name} to PDF...`);
          setImages((prev) =>
            prev.map((x) => (x.id === item.id ? { ...x, stage: "Generating PDF", error: undefined } : x))
          );

          try {
            const bytes = new Uint8Array(await item.file.arrayBuffer());
            const pdfBytes = await buildSingleImagePdf(bytes, variant, settings);
            const rawBuf = pdfBytes.buffer.slice(
              pdfBytes.byteOffset,
              pdfBytes.byteOffset + pdfBytes.byteLength
            ) as ArrayBuffer;
            const blob = new Blob([rawBuf], { type: "application/pdf" });
            const url = URL.createObjectURL(blob);

            setImages((prev) =>
              prev.map((x) =>
                x.id === item.id
                  ? { ...x, stage: "Completed", pdfBytes, pdfUrl: url, error: undefined }
                  : x
              )
            );
          } catch (err: unknown) {
            const msg = err instanceof Error ? err.message : "Failed to convert image.";
            setImages((prev) =>
              prev.map((x) => (x.id === item.id ? { ...x, stage: "Failed", error: msg } : x))
            );
          }

          doneCount += 1;
          setProgress(Math.round(10 + (doneCount / total) * 85));
        }

        setStatusStage("Completed");
        setProgress(100);
        setShowResultScreen(true);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to convert images.";
      setErrorMessage(msg);
      setStatusStage("Failed");
    } finally {
      setIsProcessing(false);
    }
  };

  const handleDownloadAllZip = () => {
    const completed = images.filter((i) => i.stage === "Completed" && i.pdfBytes);
    if (completed.length < 2) return;
    setStatusStage("Creating ZIP");
    const zipBlob = createZipBlob(
      completed.map((i) => ({ name: i.outputName, data: i.pdfBytes as Uint8Array }))
    );
    const url = URL.createObjectURL(zipBlob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `PDFNext_${variant}_to_pdf_files.zip`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
    setStatusStage("Completed");
  };

  const completedItems = images.filter((i) => i.stage === "Completed" && i.pdfUrl);
  const failedItems = images.filter((i) => i.stage === "Failed");
  const totalBytes = images.reduce((sum, i) => sum + i.file.size, 0);

  // Global Result UI integration
  if (showResultScreen && !isProcessing) {
    // Mode A (Combined) OR single image in Separate mode -> Direct PDF download, NO ZIP
    if ((outputMode === "combine" && combinedUrl) || (outputMode === "separate" && completedItems.length === 1 && images.length === 1)) {
      const singleItem = completedItems[0];
      const finalUrl = outputMode === "combine" ? (combinedUrl as string) : (singleItem.pdfUrl as string);
      const finalName = outputMode === "combine" ? combinedFileName : singleItem.outputName;
      const finalBuffer =
        outputMode === "combine"
          ? combinedBuffer
          : singleItem?.pdfBytes
          ? (singleItem.pdfBytes.buffer.slice(
              singleItem.pdfBytes.byteOffset,
              singleItem.pdfBytes.byteOffset + singleItem.pdfBytes.byteLength
            ) as ArrayBuffer)
          : null;

      return (
        <ProcessingResultScreen
          title={`${formatLabel} Converted to PDF`}
          statusDescription={
            images.length === 1
              ? `Converted "${images[0].file.name}" into a high-resolution PDF in browser memory.`
              : `Compiled ${images.length} ${formatLabel} images into a single organized PDF.`
          }
          downloadUrl={finalUrl}
          downloadFileName={finalName}
          downloadButtonLabel="Download PDF"
          pdfBuffer={finalBuffer}
          fileSize={combinedSizeBytes ?? singleItem?.pdfBytes?.length}
          pageCount={images.length}
          toolSlug={resolvedSlug}
          onUpdateDownloadFileName={setCombinedFileName}
          onStartOver={clearAll}
          onContinueEditing={() => setShowResultScreen(false)}
        />
      );
    }

    // Mode B (Separate) with multiple images
    if (completedItems.length > 0) {
      const onlyOneSucceeded = completedItems.length === 1;
      return (
        <ProcessingResultScreen
          title={
            onlyOneSucceeded
              ? `1 of ${images.length} ${formatLabel} Images Converted`
              : `${completedItems.length} Separate PDFs Ready`
          }
          statusDescription={
            onlyOneSucceeded
              ? `Only 1 PDF succeeded; download it directly or retry failed images.`
              : `Generated ${completedItems.length} individual PDFs locally in your browser.`
          }
          downloadUrl={completedItems[0].pdfUrl as string}
          downloadFileName={onlyOneSucceeded ? completedItems[0].outputName : `PDFNext_${variant}_to_pdf_files.zip`}
          downloadButtonLabel={
            onlyOneSucceeded
              ? "Download PDF"
              : `Download All as ZIP (${completedItems.length})`
          }
          onPrimaryDownload={onlyOneSucceeded ? undefined : handleDownloadAllZip}
          fileSize={totalBytes}
          toolSlug={resolvedSlug}
          onStartOver={clearAll}
          onContinueEditing={() => setShowResultScreen(false)}
          secondaryActions={
            failedItems.length > 0 ? (
              <Button
                type="button"
                variant="outline"
                size="lg"
                onClick={() => handleConvert(failedItems.map((f) => f.id))}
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
                  Individual PDF Files ({completedItems.length} ready{failedItems.length > 0 ? `, ${failedItems.length} failed` : ""})
                </CardTitle>
                {completedItems.length > 1 && (
                  <Button
                    type="button"
                    size="sm"
                    onClick={handleDownloadAllZip}
                    className="h-8 text-xs gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white"
                  >
                    <Archive className="size-3.5" />
                    <span>Download All as ZIP</span>
                  </Button>
                )}
              </CardHeader>
              <CardContent className="p-4 divide-y">
                {images.map((item) => (
                  <div key={item.id} className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <img
                        src={item.previewUrl}
                        alt={item.file.name}
                        className="size-10 rounded-md border object-cover shrink-0"
                      />
                      <div className="min-w-0">
                        <p className="text-sm font-semibold truncate">
                          {item.stage === "Completed" ? item.outputName : item.file.name}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {item.stage}
                          {item.pdfBytes ? ` â€¢ ${formatBytes(item.pdfBytes.length)}` : ""}
                          {item.error ? ` â€” ${item.error}` : ""}
                        </p>
                      </div>
                    </div>

                    {item.stage === "Completed" && item.pdfUrl ? (
                      <Button size="sm" variant="outline" className="h-8 text-xs gap-1.5 shrink-0" asChild>
                        <a href={item.pdfUrl} download={item.outputName}>
                          <Download className="size-3.5" />
                          <span>Download PDF</span>
                        </a>
                      </Button>
                    ) : item.stage === "Failed" ? (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => handleConvert([item.id])}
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
  }

  if (images.length === 0) {
    return (
      <div className="w-full max-w-4xl mx-auto flex flex-col gap-4">
        <Dropzone
          accept={acceptStr}
          multiple={true}
          maxFiles={MAX_FILES}
          maxSizeMB={MAX_SIZE_MB}
          onFilesSelected={handleImagesSelected}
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
          handleImagesSelected(Array.from(e.dataTransfer.files));
        }
      }}
    >
      {isWorkspaceDragOver && (
        <div className="absolute inset-0 z-30 rounded-2xl border-2 border-dashed border-blue-500 bg-blue-50/85 dark:bg-blue-950/75 backdrop-blur-xs flex flex-col items-center justify-center pointer-events-none">
          <Plus className="size-10 text-blue-600 dark:text-blue-400 mb-2" />
          <p className="text-base font-bold text-slate-900 dark:text-white">
            Drop {formatLabel} images to add
          </p>
        </div>
      )}

      <input
        ref={addMoreInputRef}
        type="file"
        accept={acceptStr}
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files) {
            handleImagesSelected(Array.from(e.target.files));
            e.target.value = "";
          }
        }}
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Reorderable Image Queue */}
        <div className="lg:col-span-8 flex flex-col gap-4">
          <Card className="border shadow-sm">
            <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b">
              <div className="flex items-center gap-2.5 flex-wrap">
                <CardTitle className="text-base font-semibold">
                  Selected {formatLabel} Images ({images.length})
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
                  disabled={isProcessing || images.length >= MAX_FILES}
                  onClick={() => addMoreInputRef.current?.click()}
                  className="text-xs h-8 gap-1.5"
                >
                  <Plus className="size-3.5" />
                  <span>Add More Images</span>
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
                      {statusStage}: {statusMessage}
                    </span>
                    <span className="font-mono font-semibold">{progress}%</span>
                  </div>
                  <Progress value={progress} className="h-2" />
                </div>
              )}

              <div className="divide-y rounded-xl border bg-card">
                {images.map((item, index) => (
                  <div
                    key={item.id}
                    draggable={!isProcessing}
                    onDragStart={() => setDraggedIdx(index)}
                    onDragOver={(e) => {
                      e.preventDefault();
                      if (draggedIdx !== null && draggedIdx !== index) setDragOverIdx(index);
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      if (draggedIdx !== null && draggedIdx !== index) {
                        moveImage(draggedIdx, index);
                      }
                      setDraggedIdx(null);
                      setDragOverIdx(null);
                    }}
                    onDragEnd={() => {
                      setDraggedIdx(null);
                      setDragOverIdx(null);
                    }}
                    className={cn(
                      "flex items-center justify-between p-3 text-sm transition-colors cursor-grab active:cursor-grabbing",
                      dragOverIdx === index && "bg-blue-50/70 dark:bg-blue-500/10"
                    )}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <GripVertical className="size-4 text-muted-foreground/60 shrink-0" />
                      <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-semibold text-muted-foreground">
                        {index + 1}
                      </span>
                      <div className="size-11 rounded-md border overflow-hidden bg-background shrink-0">
                        <img
                          src={item.previewUrl}
                          alt={item.file.name}
                          className="size-full object-cover"
                        />
                      </div>
                      <div className="flex flex-col min-w-0">
                        <span className="truncate font-medium text-foreground">
                          {item.file.name}
                        </span>
                        <span className="text-[11px] text-muted-foreground">
                          {formatBytes(item.file.size)}
                          {item.width && item.height ? ` â€¢ ${item.width}Ã—${item.height}px` : ""}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="size-7"
                        onClick={() => moveImage(index, index - 1)}
                        disabled={index === 0 || isProcessing}
                        aria-label="Move up"
                      >
                        <ArrowUp className="size-3.5" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="size-7"
                        onClick={() => moveImage(index, index + 1)}
                        disabled={index === images.length - 1 || isProcessing}
                        aria-label="Move down"
                      >
                        <ArrowDown className="size-3.5" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="size-7 text-destructive hover:bg-destructive/10"
                        onClick={() => removeImage(item.id)}
                        disabled={isProcessing}
                        aria-label={`Remove ${item.file.name}`}
                      >
                        <Trash2 className="size-3.5" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Right: Output Mode & PDF Page Settings */}
        <div className="lg:col-span-4 flex flex-col gap-4">
          <Card className="border shadow-sm">
            <CardHeader className="pb-3 border-b">
              <CardTitle className="text-sm font-semibold">
                Output &amp; Page Settings
              </CardTitle>
            </CardHeader>
            <CardContent className="p-4 flex flex-col gap-4">
              {/* Output Mode Selection */}
              <div className="flex flex-col gap-2">
                <Label className="text-xs font-semibold">Output Mode</Label>
                <button
                  type="button"
                  disabled={isProcessing}
                  onClick={() => setOutputMode("combine")}
                  className={cn(
                    "text-left p-3 rounded-xl border transition-all flex flex-col gap-1",
                    outputMode === "combine"
                      ? "border-blue-600 bg-blue-50/70 dark:bg-blue-500/10 ring-2 ring-blue-500/20"
                      : "border-border hover:border-slate-300 dark:hover:border-white/20"
                  )}
                >
                  <span className="text-xs font-semibold flex items-center gap-1.5">
                    <Layers className="size-3.5 text-blue-600 dark:text-blue-400" />
                    Combine Images into One PDF
                  </span>
                  <span className="text-[11px] text-muted-foreground leading-snug">
                    Convert all selected images into a single PDF document, with each image placed on a separate page.
                  </span>
                </button>

                <button
                  type="button"
                  disabled={isProcessing}
                  onClick={() => setOutputMode("separate")}
                  className={cn(
                    "text-left p-3 rounded-xl border transition-all flex flex-col gap-1",
                    outputMode === "separate"
                      ? "border-blue-600 bg-blue-50/70 dark:bg-blue-500/10 ring-2 ring-blue-500/20"
                      : "border-border hover:border-slate-300 dark:hover:border-white/20"
                  )}
                >
                  <span className="text-xs font-semibold flex items-center gap-1.5">
                    <Files className="size-3.5 text-blue-600 dark:text-blue-400" />
                    Convert Each Image into a Separate PDF
                  </span>
                  <span className="text-[11px] text-muted-foreground leading-snug">
                    Convert every selected image into an individual PDF and download all PDFs together as a ZIP file.
                  </span>
                </button>
              </div>

              {/* Page Size */}
              <div className="grid grid-cols-2 gap-3">
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="page-size" className="text-xs font-semibold">
                    Page Size
                  </Label>
                  <select
                    id="page-size"
                    value={settings.pageSize}
                    disabled={isProcessing}
                    onChange={(e) =>
                      setSettings((s) => ({ ...s, pageSize: e.target.value as PageSizeOption }))
                    }
                    className="flex h-8 rounded-md border border-input bg-background px-2.5 text-xs"
                  >
                    <option value="a4">A4</option>
                    <option value="letter">Letter</option>
                    <option value="original">Original Image</option>
                    <option value="custom">Custom (mm)</option>
                  </select>
                </div>

                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="page-orient" className="text-xs font-semibold">
                    Orientation
                  </Label>
                  <select
                    id="page-orient"
                    value={settings.orientation}
                    disabled={isProcessing}
                    onChange={(e) =>
                      setSettings((s) => ({
                        ...s,
                        orientation: e.target.value as OrientationOption,
                      }))
                    }
                    className="flex h-8 rounded-md border border-input bg-background px-2.5 text-xs"
                  >
                    <option value="auto">Auto Detect</option>
                    <option value="portrait">Portrait</option>
                    <option value="landscape">Landscape</option>
                  </select>
                </div>
              </div>

              {settings.pageSize === "custom" && (
                <div className="grid grid-cols-2 gap-3">
                  <div className="flex flex-col gap-1">
                    <Label className="text-[11px]">Width (mm)</Label>
                    <Input
                      type="number"
                      min={50}
                      max={1000}
                      value={settings.customWidthMm}
                      onChange={(e) =>
                        setSettings((s) => ({
                          ...s,
                          customWidthMm: Number(e.target.value) || 210,
                        }))
                      }
                      className="h-8 text-xs"
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <Label className="text-[11px]">Height (mm)</Label>
                    <Input
                      type="number"
                      min={50}
                      max={1000}
                      value={settings.customHeightMm}
                      onChange={(e) =>
                        setSettings((s) => ({
                          ...s,
                          customHeightMm: Number(e.target.value) || 297,
                        }))
                      }
                      className="h-8 text-xs"
                    />
                  </div>
                </div>
              )}

              {/* Placement & Margins */}
              <div className="grid grid-cols-2 gap-3">
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="img-place" className="text-xs font-semibold">
                    Placement
                  </Label>
                  <select
                    id="img-place"
                    value={settings.placement}
                    disabled={isProcessing}
                    onChange={(e) =>
                      setSettings((s) => ({
                        ...s,
                        placement: e.target.value as PlacementOption,
                      }))
                    }
                    className="flex h-8 rounded-md border border-input bg-background px-2.5 text-xs"
                  >
                    <option value="fit">Fit to Page</option>
                    <option value="fill">Fill Page</option>
                    <option value="original">Original Size</option>
                  </select>
                </div>

                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="img-margin" className="text-xs font-semibold">
                    Margins
                  </Label>
                  <select
                    id="img-margin"
                    value={settings.margin}
                    disabled={isProcessing}
                    onChange={(e) =>
                      setSettings((s) => ({
                        ...s,
                        margin: e.target.value as MarginOption,
                      }))
                    }
                    className="flex h-8 rounded-md border border-input bg-background px-2.5 text-xs"
                  >
                    <option value="none">No Margins</option>
                    <option value="small">Small (20pt)</option>
                    <option value="custom">Custom (pt)</option>
                  </select>
                </div>
              </div>

              {settings.margin === "custom" && (
                <div className="flex flex-col gap-1">
                  <Label className="text-[11px]">Custom Margin (pt)</Label>
                  <Input
                    type="number"
                    min={0}
                    max={120}
                    value={settings.customMarginPt}
                    onChange={(e) =>
                      setSettings((s) => ({
                        ...s,
                        customMarginPt: Number(e.target.value) || 0,
                      }))
                    }
                    className="h-8 text-xs"
                  />
                </div>
              )}

              {variant === "png" && (
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="png-bg" className="text-xs font-semibold">
                    Transparent PNG Background
                  </Label>
                  <select
                    id="png-bg"
                    value={settings.pngBackground}
                    disabled={isProcessing}
                    onChange={(e) =>
                      setSettings((s) => ({
                        ...s,
                        pngBackground: e.target.value as PngBackgroundOption,
                      }))
                    }
                    className="flex h-8 rounded-md border border-input bg-background px-2.5 text-xs"
                  >
                    <option value="transparent">Preserve Transparency</option>
                    <option value="white">Solid White (#FFFFFF)</option>
                    <option value="light_gray">Soft Gray (#F2F5FA)</option>
                  </select>
                </div>
              )}

              <div className="pt-2 border-t flex flex-col gap-3">
                <Button
                  type="button"
                  size="lg"
                  onClick={() => handleConvert()}
                  disabled={images.length === 0 || isProcessing}
                  className="w-full h-11 text-sm font-semibold gap-2"
                >
                  {isProcessing ? (
                    <>
                      <Loader2 className="size-4 animate-spin" />
                      <span>Converting...</span>
                    </>
                  ) : (
                    <>
                      <FileCheck className="size-4" />
                      <span>
                        Convert {images.length} {formatLabel}{images.length === 1 ? "" : "s"} to PDF
                      </span>
                    </>
                  )}
                </Button>

                <span className="text-[11px] text-muted-foreground flex items-center gap-1.5">
                  <ShieldCheck className="size-3.5 text-emerald-600 shrink-0" />
                  100% local browser processing â€¢ Zero server upload.
                </span>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
