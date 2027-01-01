"use client";

import React, { useRef, useState } from "react";
import { PDFDocument } from "pdf-lib";
import {
  Trash2,
  Download,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Plus,
  ArrowRight,
  ArrowRightCircle,
  ArrowDownAZ,
  ArrowDownZA,
  Info,
  RefreshCw,
  Files,
  ShieldCheck,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Dropzone } from "./Dropzone";
import { DocumentPreviewCard } from "./DocumentPreviewCard";
import { DocumentPreviewModal } from "./DocumentPreviewModal";
import { formatBytes } from "@/lib/utils";
import { ProcessingResultScreen } from "./ProcessingResultScreen";
import { UsageLimitModal } from "@/components/quota/UsageLimitModal";
import { useToolQuota } from "@/components/quota/useToolQuota";

interface PdfItem {
  id: string;
  file: File;
  pageCount?: number;
}

export function MergePdfTool() {
  const {
    quota,
    limitModalOpen,
    setLimitModalOpen,
    refreshQuota,
    reserveSlot,
    finalizeSlot,
    releaseSlot,
  } = useToolQuota("merge-pdf");
  const [items, setItems] = useState<PdfItem[]>([]);
  const [isProcessing, setIsProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [statusMessage, setStatusMessage] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [downloadUrl, setDownloadUrl] = useState<string | null>(null);
  const [downloadFileName, setDownloadFileName] = useState("");
  const [mergedPdfBuffer, setMergedPdfBuffer] = useState<ArrayBuffer | null>(null);
  const [mergedSizeBytes, setMergedSizeBytes] = useState<number | undefined>(undefined);

  // Drag and drop reordering states
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);
  const [isWorkspaceDragOver, setIsWorkspaceDragOver] = useState(false);
  const [sortAsc, setSortAsc] = useState(true);

  // Preview Modal states
  const [previewFile, setPreviewFile] = useState<File | null>(null);
  const [previewPageCount, setPreviewPageCount] = useState<number | undefined>(undefined);

  const addMoreInputRef = useRef<HTMLInputElement>(null);

  const handleFilesAdded = async (files: File[]) => {
    setErrorMessage(null);
    setDownloadUrl(null);

    const newItems: PdfItem[] = [];

    for (const file of files) {
      const id = `${file.name}-${Date.now()}-${Math.random()}`;
      let pageCount: number | undefined;

      try {
        const arrayBuffer = await file.arrayBuffer();
        const doc = await PDFDocument.load(arrayBuffer, { ignoreEncryption: true });
        pageCount = doc.getPageCount();
      } catch {
        // Continue even if page count read fails
      }

      newItems.push({ id, file, pageCount });
    }

    setItems((prev) => [...prev, ...newItems]);
  };

  // Reorder items
  const reorderItems = (fromIndex: number, toIndex: number) => {
    if (fromIndex === toIndex) return;
    setItems((prev) => {
      const updated = [...prev];
      const [moved] = updated.splice(fromIndex, 1);
      updated.splice(toIndex, 0, moved);
      return updated;
    });
  };

  const handleDragStart = (index: number, e: React.DragEvent) => {
    setDraggedIndex(index);
    e.dataTransfer.effectAllowed = "move";
  };

  const handleDragOverCard = (index: number, e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (draggedIndex !== null && draggedIndex !== index) {
      setDragOverIndex(index);
    }
  };

  const handleDropCard = (index: number, e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (draggedIndex !== null && draggedIndex !== index) {
      reorderItems(draggedIndex, index);
    }
    setDraggedIndex(null);
    setDragOverIndex(null);
  };

  const handleDragEnd = () => {
    setDraggedIndex(null);
    setDragOverIndex(null);
  };

  // Canvas-level file drop listener
  const handleWorkspaceDragOver = (e: React.DragEvent) => {
    if (e.dataTransfer.types.includes("Files")) {
      e.preventDefault();
      setIsWorkspaceDragOver(true);
    }
  };

  const handleWorkspaceDragLeave = (e: React.DragEvent) => {
    if (!e.currentTarget.contains(e.relatedTarget as Node)) {
      setIsWorkspaceDragOver(false);
    }
  };

  const handleWorkspaceDrop = (e: React.DragEvent) => {
    setIsWorkspaceDragOver(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      e.preventDefault();
      handleFilesAdded(Array.from(e.dataTransfer.files));
    }
  };

  // Alphabetical sort
  const toggleAlphabeticalSort = () => {
    const nextSortAsc = !sortAsc;
    setSortAsc(nextSortAsc);
    setItems((prev) => {
      const sorted = [...prev].sort((a, b) => {
        const cmp = a.file.name.localeCompare(b.file.name, undefined, {
          numeric: true,
          sensitivity: "base",
        });
        return nextSortAsc ? cmp : -cmp;
      });
      return sorted;
    });
  };

  const removeItem = (id: string) => {
    setItems((prev) => {
      const remaining = prev.filter((item) => item.id !== id);
      if (remaining.length === 0) {
        if (downloadUrl) URL.revokeObjectURL(downloadUrl);
        setDownloadUrl(null);
        setMergedPdfBuffer(null);
        setMergedSizeBytes(undefined);
        setErrorMessage(null);
        setProgress(0);
      }
      return remaining;
    });
  };

  const clearAll = () => {
    if (downloadUrl) {
      URL.revokeObjectURL(downloadUrl);
    }
    setItems([]);
    setDownloadUrl(null);
    setMergedPdfBuffer(null);
    setMergedSizeBytes(undefined);
    setErrorMessage(null);
    setProgress(0);
  };

  const handleOpenPreview = (file: File, pageCount?: number) => {
    setPreviewFile(file);
    setPreviewPageCount(pageCount);
  };

  const handleClosePreview = () => {
    setPreviewFile(null);
    setPreviewPageCount(undefined);
  };

  const handleMerge = async () => {
    if (items.length < 2) {
      setErrorMessage("Please select at least 2 PDF documents to merge.");
      return;
    }

    setIsProcessing(true);
    setProgress(5);
    setStatusMessage("Checking usage limit...");
    setErrorMessage(null);

    const reservation = await reserveSlot();
    if (!reservation.ok) {
      setIsProcessing(false);
      setProgress(0);
      setStatusMessage("");
      return;
    }

    try {
      const mergedPdf = await PDFDocument.create();
      const totalFiles = items.length;

      for (let i = 0; i < totalFiles; i++) {
        const item = items[i];
        setStatusMessage(`Reading "${item.file.name}" (${i + 1}/${totalFiles})...`);
        const fileBuffer = await item.file.arrayBuffer();

        const srcDoc = await PDFDocument.load(fileBuffer);
        const copiedPages = await mergedPdf.copyPages(
          srcDoc,
          srcDoc.getPageIndices()
        );

        copiedPages.forEach((page) => mergedPdf.addPage(page));

        const currentProgress = Math.round(((i + 1) / totalFiles) * 85);
        setProgress(currentProgress);
      }

      setStatusMessage("Finalizing merged PDF document...");
      setProgress(95);

      const mergedPdfBytes = await mergedPdf.save();
      const rawBuffer = mergedPdfBytes.buffer as ArrayBuffer;
      const blob = new Blob([rawBuffer], { type: "application/pdf" });
      const url = URL.createObjectURL(blob);

      setMergedPdfBuffer(rawBuffer);
      setMergedSizeBytes(blob.size);
      setDownloadUrl(url);
      setDownloadFileName(
        `merged_${new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19)}.pdf`
      );
      setProgress(100);
      setStatusMessage("Merge complete!");
      await finalizeSlot(reservation.reservationId);
    } catch (err: unknown) {
      await releaseSlot(reservation.reservationId);
      const message =
        err instanceof Error ? err.message : "Failed to merge PDF files.";
      setErrorMessage(
        `Processing error: ${message}. Ensure none of the documents are encrypted with an open password.`
      );
    } finally {
      setIsProcessing(false);
    }
  };

  const totalPages = items.reduce((acc, item) => acc + (item.pageCount || 0), 0);
  const totalSizeBytes = items.reduce((acc, item) => acc + item.file.size, 0);

  // 1. Initial State: Preserve Existing Global Upload UI exactly unchanged
  if (items.length === 0) {
    return (
      <div className="w-full max-w-4xl mx-auto flex flex-col gap-6">
        <Dropzone
          accept="application/pdf"
          multiple={true}
          maxFiles={20}
          maxSizeMB={50}
          onFilesSelected={handleFilesAdded}
        />
      </div>
    );
  }

  // 2. Result State: Global Processing Result Screen
  if (downloadUrl) {
    return (
      <ProcessingResultScreen
        title="PDF Documents Merged Successfully"
        statusDescription={`Merged ${items.length} PDF documents into a single unified file.`}
        downloadUrl={downloadUrl}
        downloadFileName={downloadFileName}
        pdfBuffer={mergedPdfBuffer}
        fileSize={mergedSizeBytes}
        pageCount={totalPages}
        toolSlug="merge-pdf"
        onUpdateDownloadFileName={setDownloadFileName}
        onStartOver={clearAll}
        onContinueEditing={() => setDownloadUrl(null)}
      />
    );
  }

  // 3. Post-Upload State: Document Management Workspace & Right Action Panel
  return (
    <div className="w-full max-w-7xl mx-auto flex flex-col lg:flex-row items-start gap-6 lg:gap-8">
      {/* Hidden File Picker to Append More Files */}
      <input
        ref={addMoreInputRef}
        type="file"
        accept="application/pdf"
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            handleFilesAdded(Array.from(e.target.files));
            e.target.value = "";
          }
        }}
      />

      {/* Main Document Workspace Area (Left / Center) */}
      <div
        onDragOver={handleWorkspaceDragOver}
        onDragLeave={handleWorkspaceDragLeave}
        onDrop={handleWorkspaceDrop}
        className="flex-1 w-full bg-[#F4F5F8] dark:bg-[#070A11]/60 border border-slate-200/80 dark:border-white/[0.08] rounded-2xl p-6 sm:p-8 min-h-[580px] relative flex flex-col justify-between shadow-xs transition-colors"
      >
        {/* Workspace Drag-Over Highlight Overlay */}
        {isWorkspaceDragOver && (
          <div className="absolute inset-0 z-30 rounded-2xl bg-blue-600/10 dark:bg-blue-500/15 border-2 border-dashed border-blue-600 dark:border-blue-400 backdrop-blur-[2px] flex flex-col items-center justify-center gap-3 animate-in fade-in-50">
            <div className="size-16 rounded-2xl bg-blue-600 text-white flex items-center justify-center shadow-glow-blue">
              <Plus className="size-8 stroke-[2.5]" />
            </div>
            <p className="text-base font-bold text-blue-900 dark:text-blue-200">
              Drop additional PDF documents here
            </p>
          </div>
        )}

        <div>
          {/* Document Previews Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-3 2xl:grid-cols-4 gap-5 pr-14 sm:pr-16">
            {items.map((item, index) => (
              <DocumentPreviewCard
                key={item.id}
                id={item.id}
                file={item.file}
                index={index}
                pageCount={item.pageCount}
                isDragging={draggedIndex === index}
                isDragOver={dragOverIndex === index}
                disabled={isProcessing}
                onRemove={removeItem}
                onPreview={handleOpenPreview}
                onDragStart={handleDragStart}
                onDragOver={handleDragOverCard}
                onDrop={handleDropCard}
                onDragEnd={handleDragEnd}
              />
            ))}
          </div>
        </div>

        {/* Floating Quick Action Group (Add More Files + Sort Icon) on the Right of Cards */}
        <div className="absolute right-4 sm:right-6 top-8 flex flex-col items-center gap-3 z-20">
          <button
            type="button"
            onClick={() => addMoreInputRef.current?.click()}
            title="Add more files"
            aria-label="Add more files"
            className="group relative flex size-12 sm:size-14 items-center justify-center rounded-full bg-[#2563EB] hover:bg-[#1D4ED8] dark:bg-blue-600 dark:hover:bg-blue-500 text-white shadow-lg shadow-blue-500/25 hover:scale-105 active:scale-95 transition-all focus:outline-none focus:ring-4 focus:ring-blue-500/25"
          >
            <Plus className="size-6 sm:size-7 stroke-[2.5]" />
            {/* File Count Badge Indicator */}
            <span className="absolute -top-1.5 -left-1.5 flex size-5 sm:size-6 items-center justify-center rounded-full bg-slate-950 text-white text-[11px] font-bold ring-2 ring-white dark:ring-slate-900 shadow-sm tabular-nums">
              {items.length}
            </span>
          </button>

          <button
            type="button"
            onClick={toggleAlphabeticalSort}
            title={sortAsc ? "Sort files alphabetically (A-Z)" : "Sort files reverse (Z-A)"}
            aria-label="Sort files alphabetically"
            className="flex size-10 sm:size-11 items-center justify-center rounded-full bg-white dark:bg-[#0D111D] border border-slate-200/90 dark:border-white/10 text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:white hover:bg-slate-50 dark:hover:bg-white/5 shadow-md hover:scale-105 active:scale-95 transition-all"
          >
            {sortAsc ? (
              <ArrowDownAZ className="size-5 text-slate-700 dark:text-slate-300" />
            ) : (
              <ArrowDownZA className="size-5 text-slate-700 dark:text-slate-300" />
            )}
          </button>
        </div>

        {/* Workspace Footer Hint */}
        <div className="mt-8 pt-4 border-t border-slate-200/80 dark:border-white/10 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500 dark:text-slate-400">
          <span className="flex items-center gap-1.5 font-medium">
            <ShieldCheck className="size-4 text-emerald-600 dark:text-emerald-400" />
            Zero-upload client execution • Documents stay strictly in browser memory
          </span>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={clearAll}
              disabled={isProcessing}
              className="text-muted-foreground hover:text-red-600 dark:hover:text-red-400 hover:underline flex items-center gap-1 transition-colors"
            >
              <Trash2 className="size-3.5" />
              <span>Clear all</span>
            </button>
            <span className="text-slate-300 dark:text-white/20">•</span>
            <button
              type="button"
              onClick={() => addMoreInputRef.current?.click()}
              className="font-semibold text-blue-600 dark:text-blue-400 hover:underline flex items-center gap-1"
            >
              <Plus className="size-3.5" />
              <span>Add more PDFs</span>
            </button>
          </div>
        </div>
      </div>

      {/* Right-Side Action Panel (Fixed / Sticky on Desktop) */}
      <div className="w-full lg:w-[350px] xl:w-[370px] shrink-0 sticky top-24 self-start">
        <div className="bg-white dark:bg-[#0D111D] border border-slate-200/90 dark:border-white/10 rounded-2xl p-6 sm:p-7 shadow-sm flex flex-col justify-between min-h-[520px]">
          <div className="flex flex-col gap-6">
            {/* Action Panel Heading */}
            <div className="text-center pt-1 pb-1">
              <h2 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                Merge PDF
              </h2>
            </div>

            {/* Instruction Notice Box */}
            <div className="flex items-start gap-3 p-4 rounded-xl bg-[#E8F4FD] dark:bg-blue-500/10 border border-[#B8E2FB] dark:border-blue-500/30 text-xs sm:text-sm text-slate-700 dark:text-blue-100/90 leading-relaxed font-normal">
              <Info className="size-5 shrink-0 text-[#2563EB] dark:text-blue-400 mt-0.5" />
              <span>To change the order of your PDFs, drag and drop the files as you want.</span>
            </div>

            {/* Document Queue Summary */}
            <div className="flex flex-col gap-2.5 p-4 rounded-xl bg-slate-50 dark:bg-surface-container-low/60 border border-slate-100 dark:border-white/5 text-xs">
              <div className="flex items-center justify-between text-slate-700 dark:text-slate-300">
                <span className="font-medium text-slate-500 dark:text-slate-400">Total documents:</span>
                <span className="font-bold tabular-nums text-slate-900 dark:text-white">{items.length}</span>
              </div>
              {totalPages > 0 && (
                <div className="flex items-center justify-between text-slate-700 dark:text-slate-300">
                  <span className="font-medium text-slate-500 dark:text-slate-400">Combined pages:</span>
                  <span className="font-bold tabular-nums text-slate-900 dark:text-white">{totalPages} pages</span>
                </div>
              )}
              <div className="flex items-center justify-between text-slate-700 dark:text-slate-300">
                <span className="font-medium text-slate-500 dark:text-slate-400">Combined size:</span>
                <span className="font-bold tabular-nums text-slate-900 dark:text-white">{formatBytes(totalSizeBytes)}</span>
              </div>
            </div>

            {/* Error Banner */}
            {errorMessage && (
              <div className="flex items-start gap-2 p-3 text-xs text-red-700 dark:text-red-400 bg-red-50 dark:bg-red-500/10 rounded-xl border border-red-200 dark:border-red-500/25">
                <AlertCircle className="size-4 shrink-0 mt-0.5" />
                <span className="leading-relaxed">{errorMessage}</span>
              </div>
            )}

            {/* Processing State */}
            {isProcessing && (
              <div className="flex flex-col gap-2 p-4 rounded-xl bg-blue-50/50 dark:bg-blue-500/5 border border-blue-200/60 dark:border-blue-500/20">
                <div className="flex justify-between text-xs text-slate-700 dark:text-slate-300 font-medium">
                  <span className="truncate pr-2 font-mono text-[11px]">{statusMessage}</span>
                  <span className="font-bold tabular-nums">{progress}%</span>
                </div>
                <Progress value={progress} className="h-2 w-full" />
              </div>
            )}
          </div>

          {/* Action Button Section at Bottom */}
          <div className="mt-8 pt-4 flex flex-col gap-2.5">
            <Button
              size="lg"
              onClick={handleMerge}
              disabled={items.length < 2 || isProcessing}
              className="w-full h-14 sm:h-16 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] dark:bg-blue-600 dark:hover:bg-blue-500 text-white font-bold text-base sm:text-lg shadow-lg shadow-blue-500/25 border border-blue-700/80 dark:border-blue-400/40 flex items-center justify-center gap-2.5 transition-all hover:scale-[1.01] active:scale-[0.99] disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:scale-100 disabled:shadow-none"
            >
              {isProcessing ? (
                <>
                  <Loader2 className="size-5 animate-spin mr-2" />
                  <span>Merging Documents...</span>
                </>
              ) : (
                <>
                  <span>Merge PDF</span>
                  <ArrowRightCircle className="size-6 stroke-[2.2]" />
                </>
              )}
            </Button>

            {items.length < 2 && (
              <p className="text-[12px] text-center text-slate-500 dark:text-slate-400 font-medium">
                Add at least 1 more PDF to enable merge
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Document High-Resolution Preview Modal */}
      <DocumentPreviewModal
        file={previewFile}
        pageCount={previewPageCount}
        isOpen={!!previewFile}
        onClose={handleClosePreview}
      />
      <UsageLimitModal
        open={limitModalOpen}
        quota={quota}
        onOpenChange={setLimitModalOpen}
        onQuotaReset={refreshQuota}
      />
    </div>
  );
}
