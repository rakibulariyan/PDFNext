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
  ArrowUpDown,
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

interface PdfItem {
  id: string;
  file: File;
  pageCount?: number;
}

export function MergePdfTool() {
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
    setStatusMessage("Initializing client PDF merger...");
    setErrorMessage(null);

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
    } catch (err: unknown) {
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
        className="flex-1 w-full bg-slate-50/70 dark:bg-[#070A11]/60 border border-slate-200/90 dark:border-white/[0.08] rounded-2xl p-5 sm:p-7 min-h-[560px] relative flex flex-col justify-between shadow-xs transition-colors"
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
          {/* Workspace Top Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-3 pb-5 mb-5 border-b border-slate-200/80 dark:border-white/10">
            <div className="flex items-center gap-2.5">
              <span className="text-sm font-bold text-slate-900 dark:text-white">
                Documents to merge
              </span>
              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold bg-blue-50 dark:bg-blue-500/15 text-blue-700 dark:text-blue-400 border border-blue-200/60 dark:border-blue-500/20 tabular-nums">
                {items.length} {items.length === 1 ? "file" : "files"}
              </span>
            </div>

            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={toggleAlphabeticalSort}
                title={sortAsc ? "Sort A to Z" : "Sort Z to A"}
                className="h-8 text-xs font-medium text-slate-700 dark:text-slate-200 border-slate-200 dark:border-white/10"
              >
                <ArrowUpDown className="size-3.5 mr-1.5 text-slate-500" />
                <span>{sortAsc ? "Sort A-Z" : "Sort Z-A"}</span>
              </Button>

              <Button
                variant="ghost"
                size="sm"
                onClick={clearAll}
                disabled={isProcessing}
                className="h-8 text-xs text-muted-foreground hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-500/10"
              >
                <Trash2 className="size-3.5 mr-1" />
                <span>Clear all</span>
              </Button>
            </div>
          </div>

          {/* Document Previews Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-3 xl:grid-cols-4 gap-4 sm:gap-5 pr-14 sm:pr-16">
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
        <div className="absolute right-4 sm:right-6 top-28 flex flex-col items-center gap-3 z-20">
          <button
            type="button"
            onClick={() => addMoreInputRef.current?.click()}
            title="Add more files"
            aria-label="Add more files"
            className="group relative flex size-12 sm:size-14 items-center justify-center rounded-full bg-[#2563EB] hover:bg-[#1D4ED8] dark:bg-blue-600 dark:hover:bg-blue-500 text-white shadow-glow-blue hover:scale-105 active:scale-95 transition-all focus:outline-none focus:ring-4 focus:ring-blue-500/25"
          >
            <Plus className="size-6 sm:size-7 stroke-[2.5]" />
            {/* File Count Badge Indicator */}
            <span className="absolute -top-1 -right-1 flex size-5 sm:size-6 items-center justify-center rounded-full bg-slate-950 text-white text-[11px] font-bold border-2 border-white dark:border-slate-900 shadow-sm tabular-nums">
              {items.length}
            </span>
          </button>

          <button
            type="button"
            onClick={toggleAlphabeticalSort}
            title={sortAsc ? "Sort files alphabetically (A-Z)" : "Sort files reverse (Z-A)"}
            aria-label="Sort files alphabetically"
            className="flex size-10 items-center justify-center rounded-full bg-white dark:bg-[#0D111D] border border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-50 dark:hover:bg-white/5 shadow-md hover:scale-105 active:scale-95 transition-all"
          >
            <ArrowUpDown className="size-4" />
          </button>
        </div>

        {/* Workspace Footer Hint */}
        <div className="mt-8 pt-4 border-t border-slate-200/80 dark:border-white/10 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500 dark:text-slate-400">
          <span className="flex items-center gap-1.5 font-medium">
            <ShieldCheck className="size-4 text-emerald-600 dark:text-emerald-400" />
            Zero-upload client execution • Documents stay strictly in browser memory
          </span>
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

      {/* Right-Side Action Panel (Fixed / Sticky on Desktop) */}
      <div className="w-full lg:w-[340px] xl:w-[360px] shrink-0 sticky top-24 self-start">
        <div className="bg-white dark:bg-[#0D111D] border border-slate-200/90 dark:border-white/10 rounded-2xl p-6 shadow-sm flex flex-col justify-between min-h-[480px]">
          <div className="flex flex-col gap-5">
            {/* Action Panel Heading */}
            <div className="flex items-center justify-between pb-4 border-b border-slate-100 dark:border-white/5">
              <h2 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white">
                Merge PDF
              </h2>
              <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-blue-50 dark:bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-200/60 dark:border-blue-500/20">
                Client Mode
              </span>
            </div>

            {/* Instruction Notice Box */}
            <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-blue-50/70 dark:bg-blue-500/10 border border-blue-200/60 dark:border-blue-500/20 text-xs text-blue-900 dark:text-blue-200 leading-relaxed">
              <Info className="size-4 shrink-0 text-blue-600 dark:text-blue-400 mt-0.5" />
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
          <div className="mt-6 pt-4 border-t border-slate-100 dark:border-white/5 flex flex-col gap-2.5">
            {downloadUrl ? (
              <div className="flex flex-col gap-2">
                <Button
                  size="lg"
                  className="w-full h-14 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-base shadow-md flex items-center justify-center gap-2 transition-all hover:scale-[1.01] active:scale-[0.99]"
                  asChild
                >
                  <a href={downloadUrl} download={downloadFileName}>
                    <Download className="size-5" />
                    <span>Download Merged PDF</span>
                  </a>
                </Button>

                <Button
                  variant="outline"
                  size="sm"
                  onClick={clearAll}
                  className="w-full h-9 text-xs text-slate-600 dark:text-slate-300"
                >
                  <RefreshCw className="size-3.5 mr-1.5" />
                  <span>Merge other documents</span>
                </Button>
              </div>
            ) : (
              <div className="flex flex-col gap-2">
                <Button
                  size="lg"
                  onClick={handleMerge}
                  disabled={items.length < 2 || isProcessing}
                  className="w-full h-14 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] dark:bg-blue-600 dark:hover:bg-blue-500 text-white font-semibold text-base shadow-glow-blue border border-blue-700/80 dark:border-blue-400/40 flex items-center justify-center gap-2.5 transition-all hover:scale-[1.01] active:scale-[0.99] disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:scale-100"
                >
                  {isProcessing ? (
                    <>
                      <Loader2 className="size-5 animate-spin" />
                      <span>Merging Documents...</span>
                    </>
                  ) : (
                    <>
                      <span>Merge PDF</span>
                      <ArrowRight className="size-5" />
                    </>
                  )}
                </Button>

                {items.length < 2 && (
                  <p className="text-[11px] text-center text-slate-500 dark:text-slate-400">
                    Add at least 1 more PDF to enable merge
                  </p>
                )}
              </div>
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
    </div>
  );
}
