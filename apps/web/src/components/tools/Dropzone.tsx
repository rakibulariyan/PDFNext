"use client";

import React, { useRef, useState } from "react";
import { UploadCloud, AlertCircle } from "lucide-react";
import { cn, formatBytes } from "@/lib/utils";
import { Button } from "@/components/ui/button";

interface DropzoneProps {
  accept?: string;
  multiple?: boolean;
  maxFiles?: number;
  maxSizeMB?: number;
  onFilesSelected: (files: File[]) => void;
  className?: string;
}

export function Dropzone({
  accept = "application/pdf",
  multiple = true,
  maxFiles = 20,
  maxSizeMB = 50,
  onFilesSelected,
  className,
}: DropzoneProps) {
  const [isDragOver, setIsDragOver] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const validateAndAddFiles = (selectedList: FileList | File[]) => {
    setError(null);
    const validFiles: File[] = [];
    const maxSizeBytes = maxSizeMB * 1024 * 1024;

    const filesArray = Array.from(selectedList);

    if (filesArray.length > maxFiles) {
      setError(`Maximum ${maxFiles} files allowed at once.`);
      return;
    }

    for (const file of filesArray) {
      // Validate MIME / extension
      const isPdf =
        file.type === "application/pdf" ||
        file.name.toLowerCase().endsWith(".pdf");
      if (accept === "application/pdf" && !isPdf) {
        setError(`"${file.name}" is not a recognized PDF document.`);
        return;
      }

      if (file.size > maxSizeBytes) {
        setError(
          `"${file.name}" (${formatBytes(file.size)}) exceeds the maximum allowed limit of ${maxSizeMB} MB.`
        );
        return;
      }

      validFiles.push(file);
    }

    if (validFiles.length > 0) {
      onFilesSelected(validFiles);
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      validateAndAddFiles(e.dataTransfer.files);
    }
  };

  return (
    <div className={cn("w-full flex flex-col gap-3", className)}>
      <div
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            inputRef.current?.click();
          }
        }}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        onClick={() => inputRef.current?.click()}
        className={cn(
          "relative flex flex-col items-center justify-center p-8 sm:p-12 text-center rounded-2xl border-2 border-dashed transition-all duration-200 cursor-pointer select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring shadow-card-elevation dark:shadow-sm",
          isDragOver
            ? "border-blue-600 dark:border-blue-400 bg-blue-50/70 dark:bg-blue-500/10 ring-4 ring-blue-500/15"
            : "border-slate-300 dark:border-white/15 hover:border-blue-400 dark:hover:border-blue-500/50 bg-white dark:bg-surface-container-lowest/85 hover:bg-slate-50/70 dark:hover:bg-surface-container-low/90",
          error && "border-destructive/60 bg-destructive/5"
        )}
      >
        <input
          ref={inputRef}
          type="file"
          accept={accept}
          multiple={multiple}
          className="hidden"
          onChange={(e) => {
            if (e.target.files) {
              validateAndAddFiles(e.target.files);
              e.target.value = "";
            }
          }}
        />

        <div className="flex size-12 items-center justify-center rounded-xl bg-blue-50 dark:bg-blue-500/15 border border-blue-200/70 dark:border-blue-500/25 text-blue-600 dark:text-blue-400 mb-4 shadow-xs">
          <UploadCloud className="size-6" />
        </div>

        <h4 className="text-base font-bold text-slate-900 dark:text-white mb-1">
          Select or drop {accept === "application/pdf" ? "PDF" : ""} files here
        </h4>
        <p className="text-xs text-slate-600 dark:text-on-surface-variant mb-5 max-w-sm leading-relaxed">
          Drag and drop your document here, or click to browse from your device.
        </p>

        <Button
          type="button"
          size="default"
          className="pointer-events-none h-9 text-xs font-semibold px-5"
        >
          Choose files
        </Button>

        <div className="mt-5 inline-flex items-center gap-2 px-3 py-1 rounded-full bg-slate-100/80 dark:bg-white/[0.05] border border-slate-200/80 dark:border-white/[0.08] text-[11px] font-mono text-slate-600 dark:text-slate-400 tabular-nums">
          <span>Up to {maxFiles} {maxFiles === 1 ? "file" : "files"}</span>
          <span>•</span>
          <span>Max {maxSizeMB} MB per file</span>
        </div>
      </div>

      {error && (
        <div className="flex items-center gap-2 p-3 text-xs text-red-700 dark:text-red-400 bg-red-50 dark:bg-red-500/10 rounded-xl border border-red-200 dark:border-red-500/25">
          <AlertCircle className="size-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}
    </div>
  );
}
