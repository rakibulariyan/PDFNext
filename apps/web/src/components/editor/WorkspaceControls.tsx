"use client";

import React from "react";
import {
  ZoomIn,
  ZoomOut,
  Maximize2,
  ChevronLeft,
  ChevronRight,
  RotateCw,
  PlusCircle,
  Trash2,
  FileText,
} from "lucide-react";
import { Button } from "@/components/ui/button";

interface WorkspaceControlsProps {
  currentPage: number;
  totalPages: number;
  onPageChange: (newPage: number) => void;
  scale: number;
  onZoomChange: (newScale: number) => void;
  onFitWidth: () => void;
  onFitPage: () => void;
  onRotatePage: () => void;
  onInsertBlankPage: () => void;
  onDeletePage: () => void;
  fileName?: string;
}

export function WorkspaceControls({
  currentPage,
  totalPages,
  onPageChange,
  scale,
  onZoomChange,
  onFitWidth,
  onFitPage,
  onRotatePage,
  onInsertBlankPage,
  onDeletePage,
  fileName,
}: WorkspaceControlsProps) {
  return (
    <div className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 px-4 py-2 bg-white/95 dark:bg-surface-container-lowest/95 backdrop-blur-md border border-border shadow-lg rounded-2xl select-none text-xs w-full">
      {/* Left: Page Navigation & Management */}
      <div className="flex items-center gap-1.5 flex-1 min-w-0 justify-start flex-wrap sm:flex-nowrap">
        <Button
          variant="ghost"
          size="sm"
          onClick={() => onPageChange(currentPage - 1)}
          disabled={currentPage <= 1}
          className="h-7 w-7 p-0 rounded-lg shrink-0"
          title="Previous page"
        >
          <ChevronLeft className="size-4" />
        </Button>

        <div className="flex items-center gap-1 px-1 font-medium text-foreground shrink-0">
          <span>Page</span>
          <span className="font-semibold text-primary">{currentPage}</span>
          <span>of</span>
          <span>{totalPages}</span>
        </div>

        <Button
          variant="ghost"
          size="sm"
          onClick={() => onPageChange(currentPage + 1)}
          disabled={currentPage >= totalPages}
          className="h-7 w-7 p-0 rounded-lg shrink-0"
          title="Next page"
        >
          <ChevronRight className="size-4" />
        </Button>

        <div className="w-[1px] h-4 bg-border mx-1 shrink-0 hidden sm:block" />

        {/* Page Actions */}
        <Button
          variant="ghost"
          size="sm"
          onClick={onRotatePage}
          className="h-7 px-2 text-xs gap-1 text-muted-foreground hover:text-foreground shrink-0"
          title="Rotate current page 90 degrees clockwise"
        >
          <RotateCw className="size-3.5" />
          <span className="hidden sm:inline">Rotate</span>
        </Button>

        <Button
          variant="ghost"
          size="sm"
          onClick={onInsertBlankPage}
          className="h-7 px-2 text-xs gap-1 text-muted-foreground hover:text-foreground shrink-0"
          title="Insert blank page after this page"
        >
          <PlusCircle className="size-3.5" />
          <span className="hidden sm:inline">Insert</span>
        </Button>

        <Button
          variant="ghost"
          size="sm"
          onClick={onDeletePage}
          disabled={totalPages <= 1}
          className="h-7 px-2 text-xs gap-1 text-destructive/80 hover:text-destructive hover:bg-destructive/10 shrink-0"
          title="Delete current page"
        >
          <Trash2 className="size-3.5" />
          <span className="hidden sm:inline">Delete</span>
        </Button>
      </div>

      {/* Centre: Uploaded PDF Filename */}
      {fileName && (
        <div className="order-first sm:order-none w-full sm:w-auto flex items-center justify-center shrink-0 min-w-0 max-w-full sm:max-w-[240px] md:max-w-[320px] lg:max-w-[420px] px-1">
          <div
            className="group relative flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-muted/60 dark:bg-surface-container/60 border border-border/50 text-foreground font-medium text-xs max-w-full truncate hover:bg-muted/90 transition-colors cursor-default"
            title={fileName}
          >
            <FileText className="size-3.5 text-primary shrink-0" />
            <span className="truncate select-text font-mono text-[11px] sm:text-xs">{fileName}</span>

            {/* Complete Filename Hover Tooltip Bubble */}
            <div className="pointer-events-none absolute bottom-full left-1/2 -translate-x-1/2 mb-2 hidden group-hover:flex items-center z-50 animate-in fade-in zoom-in-95 duration-150">
              <div className="bg-slate-900 dark:bg-surface-container text-white text-[11px] font-mono px-3 py-1.5 rounded-lg shadow-2xl border border-slate-700 whitespace-nowrap max-w-xs sm:max-w-md md:max-w-lg truncate">
                {fileName}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Right: Zoom Controls, Fit Width & Fit Page */}
      <div className="flex items-center gap-1.5 flex-1 min-w-0 justify-end flex-wrap sm:flex-nowrap">
        <Button
          variant="ghost"
          size="sm"
          onClick={() => onZoomChange(Math.max(0.5, Math.round((scale - 0.15) * 100) / 100))}
          disabled={scale <= 0.5}
          className="h-7 w-7 p-0 rounded-lg shrink-0"
          title="Zoom out (-)"
        >
          <ZoomOut className="size-3.5" />
        </Button>

        <span className="w-12 text-center font-mono font-medium text-xs text-foreground shrink-0">
          {Math.round(scale * 100)}%
        </span>

        <Button
          variant="ghost"
          size="sm"
          onClick={() => onZoomChange(Math.min(3.0, Math.round((scale + 0.15) * 100) / 100))}
          disabled={scale >= 3.0}
          className="h-7 w-7 p-0 rounded-lg shrink-0"
          title="Zoom in (+)"
        >
          <ZoomIn className="size-3.5" />
        </Button>

        <div className="w-[1px] h-4 bg-border mx-1 shrink-0 hidden sm:block" />

        <Button
          variant="ghost"
          size="sm"
          onClick={onFitWidth}
          className="h-7 px-2 text-xs text-muted-foreground hover:text-foreground shrink-0"
          title="Fit to width"
        >
          Fit Width
        </Button>

        <Button
          variant="ghost"
          size="sm"
          onClick={onFitPage}
          className="h-7 px-2 text-xs text-muted-foreground hover:text-foreground shrink-0"
          title="Fit to page"
        >
          <Maximize2 className="size-3.5 mr-1" /> Fit Page
        </Button>
      </div>
    </div>
  );
}
