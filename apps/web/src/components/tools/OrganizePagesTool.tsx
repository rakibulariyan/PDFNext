"use client";

import React, { useEffect, useRef, useState } from "react";
import { PDFDocument, degrees } from "pdf-lib";
import {
  RotateCw,
  RotateCcw,
  Trash2,
  ArrowLeft,
  ArrowRight,
  Loader2,
  CheckCircle2,
  AlertCircle,
  GripVertical,
  ZoomIn,
  Copy,
  Undo2,
  ArrowUpDown,
  X,
  FileText,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Dropzone } from "./Dropzone";
import { cn, formatBytes } from "@/lib/utils";
import { ProcessingResultScreen } from "./ProcessingResultScreen";

interface PageItem {
  uid: string;
  originalIndex: number;
  initialRotation: number;
  rotation: number; // 0, 90, 180, 270
}

type GridDensity = "compact" | "standard" | "large";

export function OrganizePagesTool() {
  const [file, setFile] = useState<File | null>(null);
  const [pages, setPages] = useState<PageItem[]>([]);
  const [initialPagesSnapshot, setInitialPagesSnapshot] = useState<PageItem[]>([]);
  const [thumbnails, setThumbnails] = useState<Record<number, string>>({});
  const [gridDensity, setGridDensity] = useState<GridDensity>("standard");

  // Drag-and-drop state
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);

  // Full-page preview modal state
  const [previewPage, setPreviewPage] = useState<PageItem | null>(null);
  const [previewHighResUrl, setPreviewHighResUrl] = useState<string | null>(null);
  const [isLoadingPreview, setIsLoadingPreview] = useState(false);

  // Processing & output
  const [isProcessing, setIsProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [statusMessage, setStatusMessage] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [downloadUrl, setDownloadUrl] = useState<string | null>(null);
  const [downloadFileName, setDownloadFileName] = useState("");
  const [organizedBuffer, setOrganizedBuffer] = useState<ArrayBuffer | null>(null);
  const [organizedSizeBytes, setOrganizedSizeBytes] = useState<number | undefined>(undefined);

  const renderSessionRef = useRef<number>(0);

  useEffect(() => {
    return () => {
      if (downloadUrl) URL.revokeObjectURL(downloadUrl);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const renderThumbnailsProgressively = async (selectedFile: File, count: number, sessionId: number) => {
    try {
      const pdfjsLib = await import("pdfjs-dist");
      if (!pdfjsLib.GlobalWorkerOptions.workerSrc) {
        pdfjsLib.GlobalWorkerOptions.workerSrc = `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/${pdfjsLib.version}/pdf.worker.min.js`;
      }
      const buffer = await selectedFile.arrayBuffer();
      const doc = await pdfjsLib.getDocument({ data: new Uint8Array(buffer.slice(0)) }).promise;

      const maxPreview = Math.min(count, 80);
      for (let i = 0; i < maxPreview; i++) {
        if (renderSessionRef.current !== sessionId) return;
        const page = await doc.getPage(i + 1);
        const viewport = page.getViewport({ scale: 0.4 });
        const canvas = document.createElement("canvas");
        const ctx = canvas.getContext("2d", { alpha: false });
        if (!ctx) continue;
        canvas.width = Math.max(1, Math.floor(viewport.width));
        canvas.height = Math.max(1, Math.floor(viewport.height));
        ctx.fillStyle = "#FFFFFF";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        await page.render({ canvasContext: ctx, viewport }).promise;
        const dataUrl = canvas.toDataURL("image/jpeg", 0.82);
        if (renderSessionRef.current !== sessionId) return;
        setThumbnails((prev) => ({ ...prev, [i]: dataUrl }));
      }
    } catch {
      // Fallback gracefully if PDF.js worker fails
    }
  };

  const openHighResPreview = async (item: PageItem) => {
    setPreviewPage(item);
    setPreviewHighResUrl(thumbnails[item.originalIndex] || null);
    if (!file) return;
    setIsLoadingPreview(true);
    try {
      const pdfjsLib = await import("pdfjs-dist");
      if (!pdfjsLib.GlobalWorkerOptions.workerSrc) {
        pdfjsLib.GlobalWorkerOptions.workerSrc = `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/${pdfjsLib.version}/pdf.worker.min.js`;
      }
      const buffer = await file.arrayBuffer();
      const doc = await pdfjsLib.getDocument({ data: new Uint8Array(buffer.slice(0)) }).promise;
      const page = await doc.getPage(item.originalIndex + 1);
      const viewport = page.getViewport({ scale: 1.4 });
      const canvas = document.createElement("canvas");
      const ctx = canvas.getContext("2d", { alpha: false });
      if (ctx) {
        canvas.width = Math.max(1, Math.floor(viewport.width));
        canvas.height = Math.max(1, Math.floor(viewport.height));
        ctx.fillStyle = "#FFFFFF";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        await page.render({ canvasContext: ctx, viewport }).promise;
        setPreviewHighResUrl(canvas.toDataURL("image/png"));
      }
    } catch {
      // Keep thumbnail fallback
    } finally {
      setIsLoadingPreview(false);
    }
  };

  const handleFileSelected = async (files: File[]) => {
    if (files.length === 0) return;
    const selected = files[0];
    setErrorMessage(null);
    if (downloadUrl) URL.revokeObjectURL(downloadUrl);
    setDownloadUrl(null);
    setThumbnails({});

    try {
      const buffer = await selected.arrayBuffer();
      const doc = await PDFDocument.load(buffer, { ignoreEncryption: true });
      const count = doc.getPageCount();
      if (count === 0) {
        throw new Error("PDF contains 0 pages.");
      }

      const initialPages: PageItem[] = [];
      for (let i = 0; i < count; i++) {
        const page = doc.getPage(i);
        const angle = ((page.getRotation().angle || 0) % 360 + 360) % 360;
        initialPages.push({
          uid: `p-${i}-${Date.now()}`,
          originalIndex: i,
          initialRotation: angle,
          rotation: angle,
        });
      }

      setFile(selected);
      setPages(initialPages);
      setInitialPagesSnapshot(initialPages);

      const sid = ++renderSessionRef.current;
      void renderThumbnailsProgressively(selected, count, sid);
    } catch {
      setErrorMessage(
        `Failed to parse "${selected.name}". Ensure it is a valid, unencrypted PDF.`
      );
    }
  };

  const rotatePage = (index: number, delta: 90 | -90) => {
    setPages((prev) =>
      prev.map((p, i) => {
        if (i !== index) return p;
        return { ...p, rotation: (p.rotation + delta + 360) % 360 };
      })
    );
  };

  const duplicatePage = (index: number) => {
    setPages((prev) => {
      const target = prev[index];
      if (!target) return prev;
      const copy: PageItem = {
        ...target,
        uid: `p-${target.originalIndex}-${Date.now()}-${Math.random()}`,
      };
      const updated = [...prev];
      updated.splice(index + 1, 0, copy);
      return updated;
    });
  };

  const movePage = (fromIndex: number, toIndex: number) => {
    if (fromIndex === toIndex || toIndex < 0 || toIndex >= pages.length) return;
    setPages((prev) => {
      const updated = [...prev];
      const [item] = updated.splice(fromIndex, 1);
      updated.splice(toIndex, 0, item);
      return updated;
    });
  };

  const deletePage = (index: number) => {
    if (pages.length <= 1) {
      setErrorMessage("A PDF document must retain at least one page.");
      return;
    }
    setErrorMessage(null);
    setPages((prev) => prev.filter((_, i) => i !== index));
  };

  const rotateAll = (delta: 90 | -90) => {
    setPages((prev) =>
      prev.map((p) => ({
        ...p,
        rotation: (p.rotation + delta + 360) % 360,
      }))
    );
  };

  const reverseOrder = () => {
    setPages((prev) => [...prev].reverse());
  };

  const resetOrder = () => {
    setPages(initialPagesSnapshot.map((p) => ({ ...p, uid: `p-${p.originalIndex}-${Date.now()}` })));
    setErrorMessage(null);
  };

  const handleSave = async () => {
    if (!file || pages.length === 0) return;

    setIsProcessing(true);
    setProgress(15);
    setStatusMessage("Loading original PDF...");
    setErrorMessage(null);

    try {
      const buffer = await file.arrayBuffer();
      const srcDoc = await PDFDocument.load(buffer);
      const newDoc = await PDFDocument.create();

      const total = pages.length;
      for (let i = 0; i < total; i++) {
        const item = pages[i];
        setStatusMessage(`Organizing page ${i + 1} of ${total}...`);
        const [copied] = await newDoc.copyPages(srcDoc, [item.originalIndex]);
        copied.setRotation(degrees(item.rotation));
        newDoc.addPage(copied);
        setProgress(Math.round(15 + ((i + 1) / total) * 70));
      }

      setStatusMessage("Generating organized PDF...");
      setProgress(90);

      const pdfBytes = await newDoc.save();
      const rawBuffer = pdfBytes.buffer.slice(pdfBytes.byteOffset, pdfBytes.byteOffset + pdfBytes.byteLength) as ArrayBuffer;
      const blob = new Blob([rawBuffer], { type: "application/pdf" });
      const url = URL.createObjectURL(blob);

      setOrganizedBuffer(rawBuffer);
      setOrganizedSizeBytes(blob.size);
      setDownloadUrl(url);
      const baseName = file.name.replace(/\.pdf$/i, "");
      setDownloadFileName(`${baseName}_organized.pdf`);
      setProgress(100);
      setStatusMessage("Document organized successfully!");
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : "Failed to organize PDF.");
    } finally {
      setIsProcessing(false);
    }
  };

  const resetAll = () => {
    renderSessionRef.current += 1;
    if (downloadUrl) URL.revokeObjectURL(downloadUrl);
    setFile(null);
    setPages([]);
    setInitialPagesSnapshot([]);
    setThumbnails({});
    setPreviewPage(null);
    setDownloadUrl(null);
    setOrganizedBuffer(null);
    setOrganizedSizeBytes(undefined);
    setErrorMessage(null);
    setProgress(0);
  };

  if (downloadUrl && file) {
    return (
      <ProcessingResultScreen
        title="Pages Organized Successfully"
        statusDescription={`Reordered, rotated, or organized ${pages.length} pages in "${file.name}".`}
        downloadUrl={downloadUrl}
        downloadFileName={downloadFileName}
        originalFileName={file.name}
        pdfBuffer={organizedBuffer}
        fileSize={organizedSizeBytes}
        pageCount={pages.length}
        toolSlug="organize-pages"
        onUpdateDownloadFileName={setDownloadFileName}
        onStartOver={resetAll}
        onContinueEditing={() => {
          URL.revokeObjectURL(downloadUrl);
          setDownloadUrl(null);
        }}
      />
    );
  }

  if (!file) {
    return (
      <div className="w-full max-w-4xl mx-auto flex flex-col gap-4">
        <Dropzone
          accept="application/pdf"
          multiple={false}
          maxFiles={1}
          maxSizeMB={50}
          onFilesSelected={handleFileSelected}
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

  const gridClass =
    gridDensity === "compact"
      ? "grid-cols-2 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6"
      : gridDensity === "large"
      ? "grid-cols-1 sm:grid-cols-2 md:grid-cols-3"
      : "grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5";

  return (
    <div className="w-full max-w-6xl mx-auto flex flex-col gap-4">
      <Card className="border shadow-sm">
        {/* Responsive Top Header & Toolbar */}
        <CardHeader className="flex flex-col gap-3 pb-3 border-b">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 flex-wrap min-w-0">
              <div className="w-8 h-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0">
                <FileText className="size-4" />
              </div>
              <div className="min-w-0">
                <CardTitle className="text-sm sm:text-base font-semibold truncate">
                  {file.name}
                </CardTitle>
                <p className="text-xs text-muted-foreground">
                  {formatBytes(file.size)} • {pages.length} {pages.length === 1 ? "page" : "pages"} • Drag pages to reorder
                </p>
              </div>
              <Badge variant="outline" className="text-[11px] ml-auto sm:ml-1">
                Local Memory Only
              </Badge>
            </div>

            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={resetAll}
              disabled={isProcessing}
              className="text-xs text-muted-foreground hover:text-foreground self-end sm:self-auto"
            >
              Change File
            </Button>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => rotateAll(-90)}
                disabled={isProcessing}
                className="h-8 text-xs gap-1"
              >
                <RotateCcw className="size-3.5" />
                <span className="hidden xs:inline">Rotate Left</span>
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => rotateAll(90)}
                disabled={isProcessing}
                className="h-8 text-xs gap-1"
              >
                <RotateCw className="size-3.5" />
                <span>Rotate All</span>
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={reverseOrder}
                disabled={isProcessing || pages.length < 2}
                className="h-8 text-xs gap-1"
              >
                <ArrowUpDown className="size-3.5" />
                <span>Reverse</span>
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={resetOrder}
                disabled={isProcessing}
                className="h-8 text-xs gap-1"
              >
                <Undo2 className="size-3.5" />
                <span>Reset</span>
              </Button>
            </div>

            <div className="hidden sm:flex items-center gap-1 rounded-lg border bg-muted/30 p-0.5 text-xs">
              {(["compact", "standard", "large"] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setGridDensity(mode)}
                  className={cn(
                    "px-2.5 py-1 rounded-md capitalize transition-colors",
                    gridDensity === mode
                      ? "bg-card text-foreground font-medium shadow-2xs"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  {mode}
                </button>
              ))}
            </div>
          </div>
        </CardHeader>

        <CardContent className="p-4 sm:p-5 flex flex-col gap-5">
          {/* Draggable Page Preview Grid */}
          <div
            className={cn(
              "grid gap-3 sm:gap-4 p-3 sm:p-4 rounded-xl border bg-muted/15 max-h-[620px] overflow-y-auto",
              gridClass
            )}
          >
            {pages.map((page, index) => {
              const thumb = thumbnails[page.originalIndex];
              const relativeDeg = (page.rotation - page.initialRotation + 360) % 360;
              const isDragging = dragIndex === index;
              const isDropTarget = dragOverIndex === index && dragIndex !== null && dragIndex !== index;

              return (
                <div
                  key={page.uid}
                  draggable={!isProcessing}
                  onDragStart={(e) => {
                    setDragIndex(index);
                    e.dataTransfer.effectAllowed = "move";
                    e.dataTransfer.setData("text/plain", String(index));
                  }}
                  onDragOver={(e) => {
                    e.preventDefault();
                    e.dataTransfer.dropEffect = "move";
                    if (dragOverIndex !== index) setDragOverIndex(index);
                  }}
                  onDragLeave={() => {
                    if (dragOverIndex === index) setDragOverIndex(null);
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    if (dragIndex !== null && dragIndex !== index) {
                      movePage(dragIndex, index);
                    }
                    setDragIndex(null);
                    setDragOverIndex(null);
                  }}
                  onDragEnd={() => {
                    setDragIndex(null);
                    setDragOverIndex(null);
                  }}
                  className={cn(
                    "group relative flex flex-col rounded-xl border bg-card p-2.5 shadow-xs transition-all cursor-grab active:cursor-grabbing select-none",
                    isDragging && "opacity-45 scale-95 border-primary",
                    isDropTarget && "ring-2 ring-primary border-primary bg-primary/5",
                    !isDragging && !isDropTarget && "hover:border-primary/50"
                  )}
                >
                  {/* Card Top Bar */}
                  <div className="flex items-center justify-between gap-1 mb-2 text-xs">
                    <div className="flex items-center gap-1 font-semibold text-foreground">
                      <GripVertical className="size-3.5 text-muted-foreground shrink-0" />
                      <span>Page {index + 1}</span>
                    </div>
                    <span className="text-[10px] font-mono text-muted-foreground">
                      #{page.originalIndex + 1}
                    </span>
                  </div>

                  {/* Real PDF Thumbnail Preview */}
                  <div
                    onClick={() => void openHighResPreview(page)}
                    className="relative flex aspect-[3/4] items-center justify-center rounded-lg border bg-white dark:bg-slate-900 overflow-hidden cursor-pointer"
                    title="Click to preview page"
                  >
                    {thumb ? (
                      <img
                        src={thumb}
                        alt={`Page ${page.originalIndex + 1}`}
                        draggable={false}
                        className="w-full h-full object-contain transition-transform duration-200"
                        style={{ transform: `rotate(${relativeDeg}deg)` }}
                      />
                    ) : (
                      <div className="flex flex-col items-center gap-1.5 text-muted-foreground">
                        <Loader2 className="size-4 animate-spin" />
                        <span className="text-[10px] font-mono">P.{page.originalIndex + 1}</span>
                      </div>
                    )}

                    {/* Hover Zoom Badge */}
                    <span className="absolute top-1.5 right-1.5 opacity-0 group-hover:opacity-100 transition-opacity rounded-md bg-background/90 border p-1 shadow-xs">
                      <ZoomIn className="size-3 text-foreground" />
                    </span>

                    {relativeDeg !== 0 && (
                      <span className="absolute bottom-1.5 right-1.5 text-[10px] font-mono bg-background/95 px-1.5 py-0.5 rounded border shadow-xs">
                        {relativeDeg}°
                      </span>
                    )}
                  </div>

                  {/* Page Controls */}
                  <div className="flex items-center justify-between mt-2 pt-2 border-t gap-0.5">
                    <div className="flex items-center gap-0.5">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="size-7 text-muted-foreground hover:text-foreground"
                        onClick={() => rotatePage(index, -90)}
                        title="Rotate Left"
                      >
                        <RotateCcw className="size-3.5" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="size-7 text-muted-foreground hover:text-foreground"
                        onClick={() => rotatePage(index, 90)}
                        title="Rotate Right"
                      >
                        <RotateCw className="size-3.5" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="size-7 text-muted-foreground hover:text-foreground"
                        onClick={() => duplicatePage(index)}
                        title="Duplicate Page"
                      >
                        <Copy className="size-3.5" />
                      </Button>
                    </div>

                    <div className="flex items-center gap-0.5">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="size-7 text-muted-foreground hover:text-foreground sm:hidden"
                        onClick={() => movePage(index, index - 1)}
                        disabled={index === 0}
                        title="Move Left"
                      >
                        <ArrowLeft className="size-3.5" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="size-7 text-muted-foreground hover:text-foreground sm:hidden"
                        onClick={() => movePage(index, index + 1)}
                        disabled={index === pages.length - 1}
                        title="Move Right"
                      >
                        <ArrowRight className="size-3.5" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="size-7 text-destructive hover:bg-destructive/10"
                        onClick={() => deletePage(index)}
                        title="Delete Page"
                      >
                        <Trash2 className="size-3.5" />
                      </Button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {errorMessage && (
            <div className="flex items-center gap-2 p-3 text-xs text-destructive bg-destructive/10 rounded-lg border border-destructive/20">
              <AlertCircle className="size-4 shrink-0" />
              <span>{errorMessage}</span>
            </div>
          )}

          {isProcessing && (
            <div className="flex flex-col gap-2">
              <div className="flex justify-between text-xs text-muted-foreground">
                <span>{statusMessage}</span>
                <span className="font-mono font-semibold">{progress}%</span>
              </div>
              <Progress value={progress} className="h-2" />
            </div>
          )}

          {/* Bottom Save Bar */}
          <div className="pt-2 flex flex-col sm:flex-row items-center justify-between gap-3 border-t">
            <span className="text-xs text-muted-foreground text-center sm:text-left">
              Drag thumbnails to reorder, click any page to preview, or rotate/duplicate/delete locally.
            </span>

            <Button
              type="button"
              size="lg"
              onClick={handleSave}
              disabled={isProcessing || pages.length === 0}
              className="w-full sm:w-auto h-11 px-6 text-sm font-semibold gap-2"
            >
              {isProcessing ? (
                <>
                  <Loader2 className="size-4 animate-spin" />
                  <span>Saving...</span>
                </>
              ) : (
                <>
                  <CheckCircle2 className="size-4" />
                  <span>Save Organized PDF ({pages.length} pages)</span>
                </>
              )}
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* High-Res Page Preview Modal */}
      {previewPage && (
        <div
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setPreviewPage(null)}
        >
          <div
            className="relative max-w-2xl w-full max-h-[90vh] bg-card rounded-2xl border shadow-xl flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-4 py-3 border-b">
              <span className="text-sm font-semibold">
                Original Page #{previewPage.originalIndex + 1}
              </span>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="size-8"
                onClick={() => setPreviewPage(null)}
              >
                <X className="size-4" />
              </Button>
            </div>
            <div className="p-4 bg-muted/30 flex-1 overflow-auto flex items-center justify-center min-h-[300px]">
              {isLoadingPreview && !previewHighResUrl ? (
                <Loader2 className="size-6 animate-spin text-muted-foreground" />
              ) : previewHighResUrl ? (
                <img
                  src={previewHighResUrl}
                  alt={`Preview page ${previewPage.originalIndex + 1}`}
                  className="max-h-[75vh] w-auto object-contain rounded shadow-sm transition-transform duration-200"
                  style={{
                    transform: `rotate(${(previewPage.rotation - previewPage.initialRotation + 360) % 360}deg)`,
                  }}
                />
              ) : null}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
