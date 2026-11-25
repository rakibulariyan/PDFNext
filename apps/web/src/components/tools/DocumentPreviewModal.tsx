"use client";

import React, { useEffect, useState } from "react";
import { X, FileText, Loader2, Maximize2 } from "lucide-react";
import { formatBytes } from "@/lib/utils";
import { generatePdfThumbnail } from "@/lib/pdf-thumbnail";

export interface DocumentPreviewModalProps {
  file: File | null;
  pageCount?: number;
  isOpen: boolean;
  onClose: () => void;
}

export function DocumentPreviewModal({
  file,
  pageCount,
  isOpen,
  onClose,
}: DocumentPreviewModalProps) {
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!isOpen || !file) {
      setPreviewUrl(null);
      return;
    }

    let isMounted = true;
    setLoading(true);

    // High resolution preview (scale = 1.25)
    generatePdfThumbnail(file, 1, 1.25)
      .then((url) => {
        if (isMounted) {
          setPreviewUrl(url);
          setLoading(false);
        }
      })
      .catch(() => {
        if (isMounted) {
          setPreviewUrl(null);
          setLoading(false);
        }
      });

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      isMounted = false;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen, file, onClose]);

  if (!isOpen || !file) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-slate-950/70 backdrop-blur-sm animate-in fade-in-50"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-2xl bg-white dark:bg-[#0D111D] border border-slate-200 dark:border-white/10 rounded-2xl shadow-2xl flex flex-col overflow-hidden max-h-[90vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200/80 dark:border-white/10 bg-slate-50/50 dark:bg-surface-container-low/50">
          <div className="flex items-center gap-3 min-w-0 pr-4">
            <div className="flex size-9 items-center justify-center rounded-lg bg-blue-50 dark:bg-blue-500/10 border border-blue-200/60 dark:border-blue-500/20 text-blue-600 dark:text-blue-400 shrink-0">
              <FileText className="size-5" />
            </div>
            <div className="flex flex-col min-w-0">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white truncate">
                {file.name}
              </h3>
              <p className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                {pageCount ? `${pageCount} ${pageCount === 1 ? "page" : "pages"} • ` : ""}
                {formatBytes(file.size)}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="size-8 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10 flex items-center justify-center transition-colors"
            aria-label="Close preview"
          >
            <X className="size-5" />
          </button>
        </div>

        {/* Document Page Display */}
        <div className="flex-1 overflow-y-auto p-6 flex items-center justify-center bg-slate-100/60 dark:bg-[#070A11]/80 min-h-[400px]">
          {loading ? (
            <div className="flex flex-col items-center gap-3 text-slate-500 dark:text-slate-400">
              <Loader2 className="size-8 animate-spin text-blue-600 dark:text-blue-400" />
              <span className="text-xs font-mono">Rendering high-resolution preview...</span>
            </div>
          ) : previewUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={previewUrl}
              alt={file.name}
              className="max-h-[65vh] w-auto object-contain rounded-lg shadow-lg border border-slate-200 dark:border-white/10 bg-white"
            />
          ) : (
            <div className="flex flex-col items-center gap-2 text-slate-400 dark:text-slate-500">
              <FileText className="size-12 text-slate-400" />
              <span className="text-sm font-medium">Unable to preview document page</span>
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="flex items-center justify-between px-5 py-3 border-t border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#0D111D] text-xs text-slate-500 dark:text-slate-400">
          <span className="flex items-center gap-1.5 font-medium">
            <Maximize2 className="size-3.5 text-blue-500" /> Page 1 Preview
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded-lg text-xs font-semibold bg-slate-100 hover:bg-slate-200 dark:bg-white/10 dark:hover:bg-white/15 text-slate-800 dark:text-slate-200 transition-colors"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
