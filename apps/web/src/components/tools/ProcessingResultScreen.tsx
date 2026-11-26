"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  Download,
  Printer,
  Edit3,
  Minimize2,
  Scissors,
  FilePlus,
  Trash2,
  Share2,
  Check,
  ChevronDown,
  X,
  RotateCcw,
  Crop,
  Layers,
  FileText,
  AlertTriangle,
  ChevronRight,
  Hash,
  Plus,
  ExternalLink,
  AlertCircle,
  Loader2,
  ShieldCheck,
  Lock,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { AdvancedPdfViewer } from "@/components/editor/AdvancedPdfViewer";
import {
  getGoogleDriveAccessToken,
  uploadPdfToGoogleDrive,
  GoogleDriveUploadResult,
} from "@/lib/google-drive";
import { formatBytes } from "@/lib/utils";

function GoogleDriveLogo({ className = "size-4" }: { className?: string }) {
  return (
    <svg viewBox="0 0 87.3 78" className={className} aria-hidden="true" fill="none">
      <path
        d="m6.6 66.85 3.85 6.65c.8 1.4 1.95 2.5 3.3 3.3l13.75-23.8h-27.5c0 1.55.4 3.1 1.2 4.5z"
        fill="#0066DA"
      />
      <path
        d="m43.65 25-13.75-23.8c-1.35.8-2.5 1.9-3.3 3.3l-25.4 44a9.06 9.06 0 0 0 -1.2 4.5h27.5z"
        fill="#00AC47"
      />
      <path
        d="m73.55 76.8c1.35-.8 2.5-1.9 3.3-3.3l1.6-2.75 7.65-13.25c.8-1.4 1.2-2.95 1.2-4.5h-27.502l5.852 11.5z"
        fill="#EA4335"
      />
      <path
        d="m43.65 25 13.75-23.8c-1.35-.8-2.9-1.2-4.5-1.2h-18.5c-1.6 0-3.15.45-4.5 1.2z"
        fill="#00832D"
      />
      <path
        d="m59.8 53h-32.3l-13.75 23.8c1.35.8 2.9 1.2 4.5 1.2h50.8c1.6 0 3.15-.45 4.5-1.2z"
        fill="#2684FC"
      />
      <path
        d="m73.4 26.5-12.7-22c-.8-1.4-1.95-2.5-3.3-3.3l-13.75 23.8 16.15 28h27.45c0-1.55-.4-3.1-1.2-4.5z"
        fill="#FFBA00"
      />
    </svg>
  );
}

export interface ProcessingResultScreenProps {
  title?: string;
  statusDescription?: string;
  downloadUrl: string;
  downloadFileName: string;
  downloadButtonLabel?: string;
  onPrimaryDownload?: () => void;
  isPrimaryDownloadLoading?: boolean;
  customPreviewSlot?: React.ReactNode;
  originalFileName?: string;
  pdfBuffer?: ArrayBuffer | null;
  fileSize?: number;
  pageCount?: number;
  isServerProcessed?: boolean;
  onUpdateDownloadFileName?: (name: string) => void;
  onStartOver: () => void;
  onContinueEditing?: () => void;
  secondaryActions?: React.ReactNode;
  toolSlug?: string;
}

export function ProcessingResultScreen({
  title = "Your document is ready",
  statusDescription,
  downloadUrl,
  downloadFileName,
  downloadButtonLabel,
  onPrimaryDownload,
  isPrimaryDownloadLoading = false,
  customPreviewSlot,
  originalFileName,
  pdfBuffer,
  fileSize,
  pageCount,
  isServerProcessed = false,
  onUpdateDownloadFileName,
  onStartOver,
  onContinueEditing,
  secondaryActions,
  toolSlug,
}: ProcessingResultScreenProps) {
  // Inline rename state
  const [isRenaming, setIsRenaming] = useState(false);
  const [draftName, setDraftName] = useState(downloadFileName || originalFileName || "document.pdf");
  const [isDownloadDropdownOpen, setIsDownloadDropdownOpen] = useState(false);
  const [showMoreTools, setShowMoreTools] = useState(false);
  const [shareSuccessMessage, setShareSuccessMessage] = useState<string | null>(null);

  // Buffer resolution for previewing PDFs
  const [resolvedBuffer, setResolvedBuffer] = useState<ArrayBuffer | null>(pdfBuffer || null);
  const [isLoadingBuffer, setIsLoadingBuffer] = useState(!pdfBuffer && !!downloadUrl);

  // Dialog states
  const [confirmStartOver, setConfirmStartOver] = useState(false);
  const [confirmDeleteFiles, setConfirmDeleteFiles] = useState(false);

  // Google Drive upload state
  const [isUploadingToDrive, setIsUploadingToDrive] = useState(false);
  const [driveUploadSuccess, setDriveUploadSuccess] = useState<GoogleDriveUploadResult | null>(null);
  const [driveUploadError, setDriveUploadError] = useState<string | null>(null);

  // Resolve buffer if needed (only for PDF outputs)
  useEffect(() => {
    const targetName = (downloadFileName || originalFileName || "document.pdf").toLowerCase();
    const isPdf = targetName.endsWith(".pdf");

    if (pdfBuffer) {
      setResolvedBuffer(pdfBuffer);
      setIsLoadingBuffer(false);
      return;
    }

    if (!isPdf) {
      setResolvedBuffer(null);
      setIsLoadingBuffer(false);
      return;
    }

    if (downloadUrl) {
      let cancelled = false;
      setIsLoadingBuffer(true);
      fetch(downloadUrl, { credentials: "include" })
        .then((res) => {
          if (!res.ok) throw new Error("Failed to load PDF preview");
          return res.arrayBuffer();
        })
        .then((buf) => {
          if (!cancelled) {
            setResolvedBuffer(buf);
            setIsLoadingBuffer(false);
          }
        })
        .catch(() => {
          if (!cancelled) {
            setIsLoadingBuffer(false);
          }
        });

      const computedDownloadLabel =
    downloadButtonLabel ||
    (draftName.toLowerCase().endsWith(".zip")
      ? "Download All as ZIP"
      : draftName.toLowerCase().endsWith(".docx")
      ? "Download DOCX"
      : draftName.toLowerCase().endsWith(".pptx")
      ? "Download PPTX"
      : draftName.toLowerCase().endsWith(".xlsx")
      ? "Download XLSX"
      : "Download PDF");

  return () => {
        cancelled = true;
      };
    }
  }, [pdfBuffer, downloadUrl, downloadFileName, originalFileName]);

  // Keep draftName synchronized if downloadFileName prop changes externally
  useEffect(() => {
    if (downloadFileName && downloadFileName !== draftName) {
      setDraftName(downloadFileName);
    }
  }, [downloadFileName]);

  const handleSaveRename = () => {
    const refName = downloadFileName || originalFileName || "document.pdf";
    const expectedExtMatch = refName.match(/\.[a-z0-9]+$/i);
    const expectedExt = expectedExtMatch ? expectedExtMatch[0] : ".pdf";

    let clean = draftName.trim();
    if (!clean) clean = `document${expectedExt}`;
    if (!clean.toLowerCase().endsWith(expectedExt.toLowerCase())) {
      clean = `${clean}${expectedExt}`;
    }
    setDraftName(clean);
    if (onUpdateDownloadFileName) {
      onUpdateDownloadFileName(clean);
    }
    setIsRenaming(false);
  };

  const handlePrint = () => {
    const printWindow = window.open(downloadUrl, "_blank");
    if (printWindow) {
      printWindow.focus();
      printWindow.print();
    }
  };

  const handleShare = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: draftName,
          text: `Processed document: ${draftName}`,
          url: window.location.href,
        });
        return;
      } catch {
        // Fallback to clipboard
      }
    }

    try {
      await navigator.clipboard.writeText(window.location.href);
      setShareSuccessMessage("Link copied to clipboard!");
      setTimeout(() => setShareSuccessMessage(null), 3000);
    } catch {
      setShareSuccessMessage("Share URL: " + window.location.href);
      setTimeout(() => setShareSuccessMessage(null), 4000);
    }
  };

  const handleSaveToGoogleDrive = async () => {
    if (isUploadingToDrive) return;

    setIsUploadingToDrive(true);
    setDriveUploadError(null);
    setDriveUploadSuccess(null);

    try {
      let bytes: ArrayBuffer;
      if (resolvedBuffer) {
        bytes = resolvedBuffer;
      } else {
        const res = await fetch(downloadUrl);
        bytes = await res.arrayBuffer();
      }

      const clientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID || "";
      const accessToken = await getGoogleDriveAccessToken(clientId);

      const result = await uploadPdfToGoogleDrive({
        accessToken,
        fileName: draftName,
        pdfBytes: bytes,
      });

      setDriveUploadSuccess(result);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to upload document to Google Drive.";
      setDriveUploadError(msg);
    } finally {
      setIsUploadingToDrive(false);
    }
  };

  const computedDescription =
    statusDescription ||
    (isServerProcessed
      ? "Processing complete. Your file is ready for download and will be securely cleaned up from temporary storage."
      : "Your file was processed entirely inside your local device memory with zero cloud uploads.");

  const computedDownloadLabel =
    downloadButtonLabel ||
    (draftName.toLowerCase().endsWith(".zip")
      ? "Download All as ZIP"
      : draftName.toLowerCase().endsWith(".docx")
      ? "Download DOCX"
      : draftName.toLowerCase().endsWith(".pptx")
      ? "Download PPTX"
      : draftName.toLowerCase().endsWith(".xlsx")
      ? "Download XLSX"
      : "Download PDF");

  return (
    <div className="flex flex-col gap-6 w-full max-w-7xl mx-auto py-2 animate-in fade-in duration-200">
      {/* 1. Header Banner */}
      <div className="flex items-center justify-between bg-white dark:bg-surface-container-lowest border border-slate-200 dark:border-white/[0.08] rounded-2xl px-6 py-4 shadow-xs">
        <div className="flex items-center gap-3.5">
          <div className="size-10 rounded-full bg-emerald-500/10 flex items-center justify-center text-emerald-600 dark:text-emerald-400 shrink-0">
            <CheckCircle2 className="size-6" />
          </div>
          <div className="flex flex-col">
            <h1 className="text-xl sm:text-2xl font-bold text-foreground tracking-tight">
              {title}
            </h1>
            <p className="text-xs text-muted-foreground mt-0.5">
              {computedDescription}
            </p>
          </div>
        </div>

        {/* Close / Return Button */}
        <Button
          variant="ghost"
          size="sm"
          onClick={onContinueEditing || onStartOver}
          className="h-8 w-8 p-0 text-muted-foreground hover:text-foreground rounded-full"
          title="Return"
        >
          <X className="size-4" />
        </Button>
      </div>

      {/* 2. Main Two-Column Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column — Top Action Bar & PDF Preview */}
        <div className="lg:col-span-8 flex flex-col gap-4">
          {/* Action Bar */}
          <div className="bg-white dark:bg-surface-container-lowest border border-slate-200 dark:border-white/[0.08] rounded-2xl p-4 sm:p-5 shadow-xs flex flex-col gap-3.5">
            {/* Filename & Inline Rename Control */}
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <div className="flex items-center gap-2 flex-1 min-w-0">
                <FileText className="size-4 text-emerald-600 shrink-0" />
                {isRenaming ? (
                  <div className="flex items-center gap-1.5 flex-1 max-w-sm">
                    <input
                      type="text"
                      value={draftName}
                      onChange={(e) => setDraftName(e.target.value)}
                      onKeyDown={(e) => e.key === "Enter" && handleSaveRename()}
                      autoFocus
                      className="text-xs font-semibold px-2 py-1 bg-slate-50 dark:bg-surface-container border border-emerald-500 rounded-md outline-none w-full"
                    />
                    <Button
                      size="sm"
                      onClick={handleSaveRename}
                      className="h-7 px-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs"
                    >
                      <Check className="size-3.5" />
                    </Button>
                  </div>
                ) : (
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="text-sm font-bold text-foreground truncate font-mono"
                      title={draftName}
                    >
                      {draftName}
                    </span>
                    <button
                      onClick={() => setIsRenaming(true)}
                      className="text-[11px] text-primary hover:underline font-medium shrink-0"
                    >
                      Rename
                    </button>
                  </div>
                )}
              </div>

              {/* Share notification pill */}
              {shareSuccessMessage && (
                <span className="text-xs text-emerald-600 bg-emerald-50 dark:bg-emerald-950/40 px-2.5 py-1 rounded-full border border-emerald-200 animate-in fade-in">
                  {shareSuccessMessage}
                </span>
              )}
            </div>

            {/* Primary Action Buttons */}
            <div className="flex items-center gap-2.5 flex-wrap pt-1">
              {/* Large Green Download Button with Dropdown */}
              <div className="relative inline-flex rounded-xl shadow-xs">
                {onPrimaryDownload ? (
                  <Button
                    size="lg"
                    disabled={isPrimaryDownloadLoading}
                    onClick={onPrimaryDownload}
                    className="h-11 px-6 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-sm gap-2 transition-all"
                  >
                    {isPrimaryDownloadLoading ? (
                      <Loader2 className="size-4 animate-spin" />
                    ) : (
                      <Download className="size-4" />
                    )}
                    <span>{computedDownloadLabel}</span>
                  </Button>
                ) : (
                  <>
                    <Button
                      size="lg"
                      className="h-11 px-6 rounded-l-xl rounded-r-none bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-sm gap-2 transition-all"
                      asChild
                    >
                      <a href={downloadUrl} download={draftName}>
                        <Download className="size-4" /> {computedDownloadLabel}
                      </a>
                    </Button>
                    <Button
                      size="lg"
                      onClick={() => setIsDownloadDropdownOpen(!isDownloadDropdownOpen)}
                      className="h-11 px-2.5 rounded-l-none rounded-r-xl bg-emerald-700 hover:bg-emerald-800 text-white border-l border-emerald-600/50"
                      title="More download options"
                    >
                      <ChevronDown className="size-4" />
                    </Button>
                  </>
                )}

                {isDownloadDropdownOpen && !onPrimaryDownload && (
                  <div className="absolute left-0 top-full mt-1.5 w-48 bg-white dark:bg-surface-container-lowest border border-slate-200 dark:border-white/[0.08] rounded-xl shadow-xl p-1 z-50 animate-in fade-in zoom-in-95 duration-150">
                    <a
                      href={downloadUrl}
                      download={draftName}
                      onClick={() => setIsDownloadDropdownOpen(false)}
                      className="flex items-center gap-2 px-3 py-2 text-xs text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-surface-container-high rounded-lg transition-colors"
                    >
                      <Download className="size-3.5 text-emerald-600" />
                      <span>{computedDownloadLabel}</span>
                    </a>
                    <button
                      onClick={() => {
                        handlePrint();
                        setIsDownloadDropdownOpen(false);
                      }}
                      className="w-full flex items-center gap-2 px-3 py-2 text-xs text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-surface-container-high rounded-lg transition-colors text-left"
                    >
                      <Printer className="size-3.5 text-slate-500" />
                      <span>Print Document</span>
                    </button>
                  </div>
                )}
              </div>

              {/* Add to Google Drive */}
              <Button
                variant="outline"
                size="lg"
                onClick={handleSaveToGoogleDrive}
                disabled={isUploadingToDrive}
                className="h-11 px-4 text-xs font-medium gap-2 rounded-xl border-slate-300 dark:border-white/10 bg-white dark:bg-surface-container-lowest hover:bg-slate-50 dark:hover:bg-surface-container-high transition-all cursor-pointer shadow-xs"
                title="Add copy to Google Drive"
              >
                {isUploadingToDrive ? (
                  <>
                    <Loader2 className="size-4 animate-spin text-emerald-600" />
                    <span>Adding to Drive...</span>
                  </>
                ) : (
                  <>
                    <div className="flex items-center gap-1 shrink-0">
                      <Plus className="size-3 text-emerald-600 dark:text-emerald-400 stroke-[3]" />
                      <GoogleDriveLogo className="size-4 shrink-0" />
                    </div>
                    <span>Add to Google Drive</span>
                  </>
                )}
              </Button>

              {/* Share */}
              <Button
                variant="outline"
                size="lg"
                onClick={handleShare}
                className="h-11 px-4 text-xs font-medium gap-1.5 rounded-xl border-slate-300 dark:border-white/10"
                title="Share document link"
              >
                <Share2 className="size-4 text-blue-500" />
                <span>Share</span>
              </Button>

              {/* Print */}
              <Button
                variant="outline"
                size="lg"
                onClick={handlePrint}
                className="h-11 px-4 text-xs font-medium gap-1.5 rounded-xl border-slate-300 dark:border-white/10"
                title="Print document"
              >
                <Printer className="size-4 text-slate-600 dark:text-slate-400" />
                <span>Print</span>
              </Button>

              {secondaryActions}
            </div>

            {/* Google Drive Upload Feedback Notifications */}
            {driveUploadSuccess && (
              <div className="flex items-center justify-between gap-3 px-4 py-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-900 dark:text-emerald-200 animate-in fade-in">
                <div className="flex items-center gap-2 min-w-0">
                  <CheckCircle2 className="size-4 text-emerald-600 shrink-0" />
                  <span className="truncate">
                    <strong>{driveUploadSuccess.name}</strong> was added to your Google Drive!
                  </span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {driveUploadSuccess.webViewLink && (
                    <a
                      href={driveUploadSuccess.webViewLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 px-3 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-medium transition-colors"
                    >
                      <span>Open in Drive</span>
                      <ExternalLink className="size-3" />
                    </a>
                  )}
                  <button
                    onClick={() => setDriveUploadSuccess(null)}
                    className="text-emerald-700 hover:text-emerald-900 dark:text-emerald-300 p-1"
                    title="Dismiss"
                  >
                    <X className="size-3.5" />
                  </button>
                </div>
              </div>
            )}

            {driveUploadError && (
              <div className="flex items-center justify-between gap-3 px-4 py-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs text-rose-900 dark:text-rose-200 animate-in fade-in">
                <div className="flex items-center gap-2 min-w-0">
                  <AlertCircle className="size-4 text-rose-600 shrink-0" />
                  <span className="truncate">{driveUploadError}</span>
                </div>
                <button
                  onClick={() => setDriveUploadError(null)}
                  className="text-rose-700 hover:text-rose-900 dark:text-rose-300 p-1 shrink-0"
                  title="Dismiss"
                >
                  <X className="size-3.5" />
                </button>
              </div>
            )}
          </div>

          {/* Embedded Advanced PDF Viewer or Custom Batch Preview */}
          {customPreviewSlot ? (
            customPreviewSlot
          ) : resolvedBuffer ? (
            <AdvancedPdfViewer
              pdfBuffer={resolvedBuffer}
              fileName={draftName}
              downloadUrl={downloadUrl}
            />
          ) : isLoadingBuffer ? (
            <div className="w-full h-96 flex flex-col items-center justify-center bg-zinc-950 rounded-2xl border border-zinc-800 text-zinc-400 text-xs gap-3">
              <Loader2 className="size-6 animate-spin text-emerald-500" />
              <span>Rendering high-resolution document preview...</span>
            </div>
          ) : (
            <div className="w-full h-80 flex flex-col items-center justify-center bg-slate-50 dark:bg-surface-container-lowest rounded-2xl border border-slate-200 dark:border-white/[0.08] text-muted-foreground text-xs gap-2 p-6 text-center">
              <FileText className="size-10 text-emerald-600 mb-2 opacity-80" />
              <p className="font-semibold text-foreground text-sm">{draftName}</p>
              <p>Your document is ready for download.</p>
              <Button size="sm" className="mt-2 bg-emerald-600 hover:bg-emerald-700 text-white" asChild>
                <a href={downloadUrl} download={draftName}>
                  <Download className="size-3.5 mr-1.5" /> Download Now
                </a>
              </Button>
            </div>
          )}
        </div>

        {/* Right Column — Summary & Next Actions */}
        <div className="lg:col-span-4 flex flex-col gap-4">
          {/* 1. Document Summary Card */}
          <Card className="border border-slate-200 dark:border-white/[0.08] shadow-xs overflow-hidden">
            <div className="p-4 bg-slate-50/80 dark:bg-surface-container/60 border-b border-slate-200 dark:border-white/[0.08]">
              <h2 className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                <FileText className="size-3.5 text-primary" />
                Document Summary
              </h2>
            </div>
            <CardContent className="p-4 flex flex-col gap-3">
              <div className="flex items-center justify-between text-xs py-1 border-b border-border/40">
                <span className="text-muted-foreground">Output File</span>
                <span className="font-semibold text-foreground truncate max-w-[180px]" title={draftName}>
                  {draftName}
                </span>
              </div>
              {fileSize !== undefined && (
                <div className="flex items-center justify-between text-xs py-1 border-b border-border/40">
                  <span className="text-muted-foreground">File Size</span>
                  <span className="font-mono font-medium text-foreground">{formatBytes(fileSize)}</span>
                </div>
              )}
              {pageCount !== undefined && (
                <div className="flex items-center justify-between text-xs py-1 border-b border-border/40">
                  <span className="text-muted-foreground">Page Count</span>
                  <span className="font-semibold text-foreground">{pageCount} {pageCount === 1 ? "page" : "pages"}</span>
                </div>
              )}
              <div className="flex items-center justify-between text-xs py-1">
                <span className="text-muted-foreground">Processing Mode</span>
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                  {isServerProcessed ? (
                    <>
                      <Lock className="size-3" /> Secure Server Worker
                    </>
                  ) : (
                    <>
                      <ShieldCheck className="size-3" /> 100% In-Browser Memory
                    </>
                  )}
                </span>
              </div>
            </CardContent>
          </Card>

          {/* 2. Action Panel */}
          <Card className="border-slate-200 dark:border-white/[0.08] shadow-xs p-3 flex flex-col gap-2">
            {onContinueEditing && (
              <Button
                variant="outline"
                size="sm"
                onClick={onContinueEditing}
                className="w-full h-9 text-xs font-medium gap-2 border-primary/40 text-primary hover:bg-primary/10"
              >
                <Edit3 className="size-3.5" /> Modify Settings / Back
              </Button>
            )}

            <Button
              variant="outline"
              size="sm"
              onClick={() => setConfirmStartOver(true)}
              className="w-full h-9 text-xs font-medium gap-2 text-foreground hover:bg-secondary"
            >
              <RotateCcw className="size-3.5" /> Process Another File
            </Button>

            <Button
              variant="ghost"
              size="sm"
              onClick={() => setConfirmDeleteFiles(true)}
              className="w-full h-9 text-xs font-medium gap-2 text-destructive hover:text-destructive hover:bg-destructive/10"
            >
              <Trash2 className="size-3.5" /> Delete Files Now
            </Button>
          </Card>

          {/* 3. Next steps with this document */}
          <Card className="border border-border/80 shadow-xs overflow-hidden">
            <div className="p-4 bg-secondary/40 border-b border-border/80">
              <h2 className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                <FileText className="size-3.5 text-primary" />
                Next steps with this document
              </h2>
            </div>

            <CardContent className="p-3 flex flex-col gap-1.5">
              {/* Edit existing text */}
              <Link
                href="/tools/edit-pdf"
                className="w-full flex items-center gap-3 p-2.5 rounded-lg hover:bg-secondary/70 transition-colors text-left group"
              >
                <div className="size-8 rounded-md bg-secondary text-foreground flex items-center justify-center shrink-0">
                  <Edit3 className="size-4" />
                </div>
                <div className="flex flex-col flex-1 leading-tight">
                  <span className="text-xs font-semibold text-foreground">Edit PDF Text</span>
                  <span className="text-[11px] text-muted-foreground">Directly replace existing words</span>
                </div>
                <ChevronRight className="size-3.5 text-muted-foreground" />
              </Link>

              {/* Compress PDF */}
              {toolSlug !== "compress-pdf" && (
                <Link
                  href="/tools/compress-pdf"
                  className="w-full flex items-center gap-3 p-2.5 rounded-lg hover:bg-secondary/70 transition-colors text-left group"
                >
                  <div className="size-8 rounded-md bg-secondary text-foreground flex items-center justify-center shrink-0">
                    <Minimize2 className="size-4" />
                  </div>
                  <div className="flex flex-col flex-1 leading-tight">
                    <span className="text-xs font-semibold text-foreground">Compress PDF</span>
                    <span className="text-[11px] text-muted-foreground">Reduce file size without losing quality</span>
                  </div>
                  <ChevronRight className="size-3.5 text-muted-foreground" />
                </Link>
              )}

              {/* Split / Extract */}
              {toolSlug !== "split-pdf" && (
                <Link
                  href="/tools/split-pdf"
                  className="w-full flex items-center gap-3 p-2.5 rounded-lg hover:bg-secondary/70 transition-colors text-left group"
                >
                  <div className="size-8 rounded-md bg-secondary text-foreground flex items-center justify-center shrink-0">
                    <Scissors className="size-4" />
                  </div>
                  <div className="flex flex-col flex-1 leading-tight">
                    <span className="text-xs font-semibold text-foreground">Split PDF</span>
                    <span className="text-[11px] text-muted-foreground">Extract specific page ranges</span>
                  </div>
                  <ChevronRight className="size-3.5 text-muted-foreground" />
                </Link>
              )}

              {/* Merge */}
              {toolSlug !== "merge-pdf" && (
                <Link
                  href="/tools/merge-pdf"
                  className="w-full flex items-center gap-3 p-2.5 rounded-lg hover:bg-secondary/70 transition-colors text-left group"
                >
                  <div className="size-8 rounded-md bg-secondary text-foreground flex items-center justify-center shrink-0">
                    <FilePlus className="size-4" />
                  </div>
                  <div className="flex flex-col flex-1 leading-tight">
                    <span className="text-xs font-semibold text-foreground">Merge PDF</span>
                    <span className="text-[11px] text-muted-foreground">Combine with other documents</span>
                  </div>
                  <ChevronRight className="size-3.5 text-muted-foreground" />
                </Link>
              )}

              {/* Organize Pages */}
              {toolSlug !== "organize-pages" && (
                <Link
                  href="/tools/organize-pages"
                  className="w-full flex items-center gap-3 p-2.5 rounded-lg hover:bg-secondary/70 transition-colors text-left group"
                >
                  <div className="size-8 rounded-md bg-secondary text-foreground flex items-center justify-center shrink-0">
                    <Crop className="size-4" />
                  </div>
                  <div className="flex flex-col flex-1 leading-tight">
                    <span className="text-xs font-semibold text-foreground">Organize Pages</span>
                    <span className="text-[11px] text-muted-foreground">Reorder, rotate, or delete pages</span>
                  </div>
                  <ChevronRight className="size-3.5 text-muted-foreground" />
                </Link>
              )}

              {/* Show More Tools Toggle */}
              {showMoreTools && (
                <div className="flex flex-col gap-1.5 pt-1 border-t border-border/70 animate-in fade-in duration-150">
                  <Link
                    href="/tools/watermark-pdf"
                    className="w-full flex items-center gap-3 p-2.5 rounded-lg hover:bg-secondary/70 transition-colors text-left group"
                  >
                    <div className="size-8 rounded-md bg-secondary text-foreground flex items-center justify-center shrink-0">
                      <Layers className="size-4" />
                    </div>
                    <div className="flex flex-col flex-1 leading-tight">
                      <span className="text-xs font-semibold text-foreground">Watermark PDF</span>
                      <span className="text-[11px] text-muted-foreground">Add security stamps</span>
                    </div>
                  </Link>

                  <Link
                    href="/tools/page-numbers"
                    className="w-full flex items-center gap-3 p-2.5 rounded-lg hover:bg-secondary/70 transition-colors text-left group"
                  >
                    <div className="size-8 rounded-md bg-secondary text-foreground flex items-center justify-center shrink-0">
                      <Hash className="size-4" />
                    </div>
                    <div className="flex flex-col flex-1 leading-tight">
                      <span className="text-xs font-semibold text-foreground">Page Numbers</span>
                      <span className="text-[11px] text-muted-foreground">Insert header/footer numbering</span>
                    </div>
                  </Link>
                </div>
              )}

              <button
                onClick={() => setShowMoreTools(!showMoreTools)}
                className="text-xs text-primary hover:underline text-center py-2 font-medium"
              >
                {showMoreTools ? "Show Less" : "Show More Tools"}
              </button>
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Confirmation Modal: Start Over */}
      {confirmStartOver && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in duration-150"
        >
          <div className="w-full max-w-sm bg-white dark:bg-surface-container-lowest border border-slate-200 dark:border-white/[0.08] rounded-2xl shadow-2xl p-6 flex flex-col gap-4 text-center">
            <div className="size-12 rounded-full bg-amber-500/10 text-amber-600 flex items-center justify-center mx-auto">
              <RotateCcw className="size-6" />
            </div>
            <div>
              <h3 className="text-base font-bold text-foreground">Process Another File?</h3>
              <p className="text-xs text-muted-foreground mt-1">
                This will reset your current workspace and allow you to upload new documents.
              </p>
            </div>
            <div className="flex items-center gap-2 pt-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setConfirmStartOver(false)}
                className="flex-1 h-9 text-xs"
              >
                Cancel
              </Button>
              <Button
                size="sm"
                onClick={() => {
                  setConfirmStartOver(false);
                  onStartOver();
                }}
                className="flex-1 h-9 text-xs bg-amber-600 hover:bg-amber-700 text-white"
              >
                Yes, Start Over
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Confirmation Modal: Delete Files */}
      {confirmDeleteFiles && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in duration-150"
        >
          <div className="w-full max-w-sm bg-white dark:bg-surface-container-lowest border border-slate-200 dark:border-white/[0.08] rounded-2xl shadow-2xl p-6 flex flex-col gap-4 text-center">
            <div className="size-12 rounded-full bg-rose-500/10 text-rose-600 flex items-center justify-center mx-auto">
              <AlertTriangle className="size-6" />
            </div>
            <div>
              <h3 className="text-base font-bold text-foreground">Delete Files?</h3>
              <p className="text-xs text-muted-foreground mt-1">
                This will immediately purge all session buffers and temporary memory. Download your file first if you need it.
              </p>
            </div>
            <div className="flex items-center gap-2 pt-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setConfirmDeleteFiles(false)}
                className="flex-1 h-9 text-xs"
              >
                Cancel
              </Button>
              <Button
                variant="destructive"
                size="sm"
                onClick={() => {
                  setConfirmDeleteFiles(false);
                  onStartOver();
                }}
                className="flex-1 h-9 text-xs"
              >
                Delete Now
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
