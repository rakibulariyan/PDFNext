"use client";

import React, { useRef, useState } from "react";
import { UploadCloud, File, AlertCircle } from "lucide-react";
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
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        onClick={() => inputRef.current?.click()}
        className={cn(
          "relative flex flex-col items-center justify-center p-8 sm:p-12 text-center rounded-xl border-2 border-dashed transition-all cursor-pointer select-none",
          isDragOver
            ? "border-primary bg-primary/5 ring-4 ring-primary/10"
            : "border-border hover:border-primary/50 hover:bg-muted/30 bg-card",
          error && "border-destructive/50 bg-destructive/5"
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
              e.target.value = ""; // Reset
            }
          }}
        />

        <div className="flex size-10 items-center justify-center rounded-lg bg-secondary text-foreground mb-3">
          <UploadCloud className="size-5" />
        </div>

        <h4 className="text-sm font-semibold text-foreground mb-1">
          Select or drop PDF files here
        </h4>
        <p className="text-xs text-muted-foreground mb-4 max-w-sm leading-relaxed">
          Files are processed locally on your device in browser memory.
        </p>

        <Button
          type="button"
          size="sm"
          variant="secondary"
          className="pointer-events-none h-8 text-xs font-medium px-4"
        >
          Choose files
        </Button>

        <div className="mt-4 flex items-center gap-2 text-[11px] text-muted-foreground tabular-nums">
          <span>Up to {maxFiles} files</span>
          <span>•</span>
          <span>Max {maxSizeMB} MB per file</span>
        </div>
      </div>

      {error && (
        <div className="flex items-center gap-2 p-3 text-xs text-destructive bg-destructive/10 rounded-md border border-destructive/20">
          <AlertCircle className="size-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}
    </div>
  );
}
