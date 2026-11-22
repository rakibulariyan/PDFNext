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
}: WorkspaceControlsProps) {
  return (
    <div className="flex items-center justify-between gap-3 px-4 py-2 bg-white/95 dark:bg-zinc-900/95 backdrop-blur-md border border-border shadow-lg rounded-2xl select-none flex-wrap text-xs">
      {/* Page Navigation & Management */}
      <div className="flex items-center gap-1.5">
        <Button
          variant="ghost"
          size="sm"
          onClick={() => onPageChange(currentPage - 1)}
          disabled={currentPage <= 1}
          className="h-7 w-7 p-0 rounded-lg"
          title="Previous page"
        >
          <ChevronLeft className="size-4" />
        </Button>

        <div className="flex items-center gap-1 px-1 font-medium text-foreground">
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
          className="h-7 w-7 p-0 rounded-lg"
          title="Next page"
        >
          <ChevronRight className="size-4" />
        </Button>

        <div className="w-[1px] h-4 bg-border mx-1" />

        {/* Page Actions */}
        <Button
          variant="ghost"
          size="sm"
          onClick={onRotatePage}
          className="h-7 px-2 text-xs gap-1 text-muted-foreground hover:text-foreground"
          title="Rotate current page 90 degrees clockwise"
        >
          <RotateCw className="size-3.5" />
          <span className="hidden sm:inline">Rotate</span>
        </Button>

        <Button
          variant="ghost"
          size="sm"
          onClick={onInsertBlankPage}
          className="h-7 px-2 text-xs gap-1 text-muted-foreground hover:text-foreground"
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
          className="h-7 px-2 text-xs gap-1 text-destructive/80 hover:text-destructive hover:bg-destructive/10"
          title="Delete current page"
        >
          <Trash2 className="size-3.5" />
          <span className="hidden sm:inline">Delete</span>
        </Button>
      </div>

      {/* Zoom Controls */}
      <div className="flex items-center gap-1.5">
        <Button
          variant="ghost"
          size="sm"
          onClick={() => onZoomChange(Math.max(0.5, Math.round((scale - 0.15) * 100) / 100))}
          disabled={scale <= 0.5}
          className="h-7 w-7 p-0 rounded-lg"
          title="Zoom out (-)"
        >
          <ZoomOut className="size-3.5" />
        </Button>

        <span className="w-12 text-center font-mono font-medium text-xs text-foreground">
          {Math.round(scale * 100)}%
        </span>

        <Button
          variant="ghost"
          size="sm"
          onClick={() => onZoomChange(Math.min(3.0, Math.round((scale + 0.15) * 100) / 100))}
          disabled={scale >= 3.0}
          className="h-7 w-7 p-0 rounded-lg"
          title="Zoom in (+)"
        >
          <ZoomIn className="size-3.5" />
        </Button>

        <div className="w-[1px] h-4 bg-border mx-1" />

        <Button
          variant="ghost"
          size="sm"
          onClick={onFitWidth}
          className="h-7 px-2 text-xs text-muted-foreground hover:text-foreground"
          title="Fit to width"
        >
          Fit Width
        </Button>

        <Button
          variant="ghost"
          size="sm"
          onClick={onFitPage}
          className="h-7 px-2 text-xs text-muted-foreground hover:text-foreground"
          title="Fit to page"
        >
          <Maximize2 className="size-3.5 mr-1" /> Fit Page
        </Button>
      </div>
    </div>
  );
}
