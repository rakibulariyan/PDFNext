"use client";

import React, { useEffect, useState } from "react";
import { Eye, Trash2, FileText, GripVertical, Loader2 } from "lucide-react";
import { cn, formatBytes } from "@/lib/utils";
import { generatePdfThumbnail } from "@/lib/pdf-thumbnail";

export interface DocumentPreviewCardProps {
  id: string;
  file: File;
  index: number;
  pageCount?: number;
  isSelected?: boolean;
  isDragging?: boolean;
  isDragOver?: boolean;
  disabled?: boolean;
  onRemove: (id: string) => void;
  onPreview: (file: File, pageCount?: number) => void;
  onDragStart?: (index: number, e: React.DragEvent) => void;
  onDragOver?: (index: number, e: React.DragEvent) => void;
  onDragLeave?: (index: number, e: React.DragEvent) => void;
  onDrop?: (index: number, e: React.DragEvent) => void;
  onDragEnd?: () => void;
}

export function DocumentPreviewCard({
  id,
  file,
  index,
  pageCount,
  isSelected = false,
  isDragging = false,
  isDragOver = false,
  disabled = false,
  onRemove,
  onPreview,
  onDragStart,
  onDragOver,
  onDragLeave,
  onDrop,
  onDragEnd,
}: DocumentPreviewCardProps) {
  const [thumbnailUrl, setThumbnailUrl] = useState<string | null>(null);
  const [loadingThumbnail, setLoadingThumbnail] = useState(true);

  useEffect(() => {
    let isMounted = true;
    setLoadingThumbnail(true);

    generatePdfThumbnail(file, 1, 0.45)
      .then((url) => {
        if (isMounted) {
          setThumbnailUrl(url);
          setLoadingThumbnail(false);
        }
      })
      .catch(() => {
        if (isMounted) {
          setThumbnailUrl(null);
          setLoadingThumbnail(false);
        }
      });

    return () => {
      isMounted = false;
    };
  }, [file]);

  return (
    <div
      draggable={!disabled}
      onDragStart={(e) => onDragStart?.(index, e)}
      onDragOver={(e) => onDragOver?.(index, e)}
      onDragLeave={(e) => onDragLeave?.(index, e)}
      onDrop={(e) => onDrop?.(index, e)}
      onDragEnd={onDragEnd}
      className={cn(
        "group relative flex flex-col items-center bg-white dark:bg-[#0D111D] border rounded-xl p-3 sm:p-3.5 transition-all duration-200 select-none",
        isDragging
          ? "opacity-30 scale-95 border-dashed border-blue-500 shadow-none"
          : "border-slate-200/90 dark:border-white/10 shadow-sm hover:shadow-md hover:border-blue-300 dark:hover:border-blue-500/40",
        isDragOver && "ring-2 ring-blue-500 border-blue-500 scale-[1.02] bg-blue-50/40 dark:bg-blue-500/10",
        isSelected && "ring-2 ring-blue-600 border-blue-600 dark:ring-blue-500 dark:border-blue-500",
        disabled && "pointer-events-none opacity-60"
      )}
    >
      {/* Index Badge */}
      <div className="absolute top-2 left-2 z-10 flex size-5 sm:size-6 items-center justify-center rounded-md bg-slate-900/75 dark:bg-white/90 text-white dark:text-slate-900 text-[10px] sm:text-xs font-mono font-bold shadow-xs backdrop-blur-xs">
        {index + 1}
      </div>

      {/* Drag Handle Indicator */}
      <div
        className="absolute top-2 right-2 z-10 flex size-6 items-center justify-center rounded-md text-slate-400 dark:text-slate-500 opacity-0 group-hover:opacity-100 transition-opacity cursor-grab active:cursor-grabbing"
        title="Drag to reorder"
      >
        <GripVertical className="size-4" />
      </div>

      {/* Document Thumbnail Canvas / Aspect Ratio Wrapper */}
      <div className="relative w-full aspect-[1/1.38] rounded-lg overflow-hidden bg-slate-100 dark:bg-surface-container-high/40 border border-slate-200/80 dark:border-white/5 flex items-center justify-center shadow-xs">
        {loadingThumbnail ? (
          <div className="flex flex-col items-center justify-center gap-2 text-slate-400 dark:text-slate-500">
            <Loader2 className="size-5 animate-spin text-blue-600 dark:text-blue-400" />
            <span className="text-[10px] font-mono">Rendering...</span>
          </div>
        ) : thumbnailUrl ? (
          // Rendered Actual PDF First Page
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={thumbnailUrl}
            alt={file.name}
            className="w-full h-full object-contain pointer-events-none transition-transform duration-300 group-hover:scale-[1.02]"
            loading="lazy"
          />
        ) : (
          // Graceful Vector Fallback
          <div className="flex flex-col items-center justify-center gap-1.5 p-4 text-center">
            <FileText className="size-10 text-blue-500/80 dark:text-blue-400/80" />
            <span className="text-[10px] font-medium text-slate-500 dark:text-slate-400 uppercase tracking-wider">
              PDF Document
            </span>
          </div>
        )}

        {/* Hover Quick Action Overlay */}
        <div className="absolute inset-0 bg-slate-950/40 backdrop-blur-[2px] opacity-0 group-hover:opacity-100 transition-opacity duration-200 flex items-center justify-center gap-2 p-2">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onPreview(file, pageCount);
            }}
            title="Preview document"
            aria-label={`Preview ${file.name}`}
            className="size-8 rounded-lg bg-white/95 dark:bg-slate-900/90 text-slate-700 dark:text-slate-200 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-white shadow-sm flex items-center justify-center transition-all hover:scale-110 focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <Eye className="size-4" />
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onRemove(id);
            }}
            title="Remove from workspace"
            aria-label={`Remove ${file.name}`}
            className="size-8 rounded-lg bg-white/95 dark:bg-slate-900/90 text-slate-700 dark:text-slate-200 hover:text-red-600 dark:hover:text-red-400 hover:bg-white shadow-sm flex items-center justify-center transition-all hover:scale-110 focus:outline-none focus:ring-2 focus:ring-red-500"
          >
            <Trash2 className="size-4" />
          </button>
        </div>
      </div>

      {/* Filename & Metadata */}
      <div className="w-full mt-2.5 flex flex-col items-center text-center px-1">
        <span
          className="w-full text-xs font-semibold text-slate-900 dark:text-white truncate"
          title={file.name}
        >
          {file.name}
        </span>
        <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
          {pageCount ? `${pageCount} ${pageCount === 1 ? "page" : "pages"} • ` : ""}
          {formatBytes(file.size)}
        </span>
      </div>
    </div>
  );
}
