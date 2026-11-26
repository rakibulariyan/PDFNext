"use client";

import React, { useRef, useState } from "react";
import { CloudUpload, Upload, AlertCircle, Loader2 } from "lucide-react";
import { cn, formatBytes } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";

export interface DropzoneProps {
  accept?: string;
  multiple?: boolean;
  maxFiles?: number;
  maxSizeMB?: number;
  onFilesSelected: (files: File[]) => void;
  className?: string;
  isUploading?: boolean;
  uploadProgress?: number;
  disabled?: boolean;
}

export function Dropzone({
  accept = "application/pdf",
  multiple = true,
  maxFiles = 20,
  maxSizeMB = 50,
  onFilesSelected,
  className,
  isUploading = false,
  uploadProgress = 0,
  disabled = false,
}: DropzoneProps) {
  const [isDragOver, setIsDragOver] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const validateAndAddFiles = (selectedList: FileList | File[]) => {
    if (disabled || isUploading) return;
    setError(null);
    const validFiles: File[] = [];
    const maxSizeBytes = maxSizeMB * 1024 * 1024;

    const filesArray = Array.from(selectedList);

    if (filesArray.length > maxFiles) {
      setError(`Maximum ${maxFiles} ${maxFiles === 1 ? "file" : "files"} allowed at once.`);
      return;
    }

    for (const file of filesArray) {
      // Validate MIME / extension against accept prop
      const lowerName = file.name.toLowerCase();
      if (accept === "application/pdf") {
        const isPdf = file.type === "application/pdf" || lowerName.endsWith(".pdf");
        if (!isPdf) {
          setError(`"${file.name}" is not a recognized PDF document.`);
          return;
        }
      } else if (accept && accept !== "*") {
        const acceptedTokens = accept.split(",").map((t) => t.trim().toLowerCase()).filter(Boolean);
        const matches = acceptedTokens.some((token) => {
          if (token.startsWith(".")) return lowerName.endsWith(token);
          if (token.endsWith("/*")) {
            const prefix = token.slice(0, -1);
            return file.type.toLowerCase().startsWith(prefix);
          }
          return file.type.toLowerCase() === token;
        });
        if (!matches) {
          setError(`"${file.name}" does not match the accepted file format (${accept}).`);
          return;
        }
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
    if (disabled || isUploading) return;
    setIsDragOver(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);
    if (disabled || isUploading) return;
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      validateAndAddFiles(e.dataTransfer.files);
    }
  };

  const handleTriggerFilePicker = (e?: React.MouseEvent | React.KeyboardEvent) => {
    if (e) {
      e.stopPropagation();
    }
    if (disabled || isUploading) return;
    inputRef.current?.click();
  };

  const acceptedLabel =
    accept === "application/pdf"
      ? "PDF files"
      : accept.includes("png") && !accept.includes("jpeg") && !accept.includes("jpg")
      ? "PNG images"
      : (accept.includes("jpeg") || accept.includes("jpg")) && !accept.includes("png")
      ? "JPG / JPEG images"
      : accept.includes("image")
      ? "Image files"
      : accept.includes(".docx")
      ? "Word files (.doc, .docx)"
      : accept.includes(".pptx")
      ? "PowerPoint files (.ppt, .pptx)"
      : accept.includes(".xlsx")
      ? "Excel files (.xls, .xlsx)"
      : accept.includes(".html")
      ? "HTML files (.html, .htm)"
      : "Supported files";

  return (
    <div className={cn("w-full flex flex-col gap-3.5", className)}>
      <div
        role="button"
        tabIndex={disabled || isUploading ? -1 : 0}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            handleTriggerFilePicker(e);
          }
        }}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        onClick={() => handleTriggerFilePicker()}
        className={cn(
          "group relative flex flex-col items-center justify-center p-8 sm:p-12 lg:p-14 text-center rounded-2xl sm:rounded-[20px] border-2 border-dashed transition-all duration-300 ease-out select-none shadow-card-elevation dark:shadow-sm backdrop-blur-sm",
          disabled || isUploading
            ? "cursor-not-allowed opacity-80 border-slate-200 dark:border-white/10 bg-slate-50/50 dark:bg-surface-container-lowest/50"
            : "cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2",
          !disabled && !isUploading && (
            isDragOver
              ? "border-blue-600 dark:border-blue-400 bg-blue-50/80 dark:bg-blue-500/10 ring-4 ring-blue-500/15 scale-[1.005]"
              : "border-slate-200/90 dark:border-white/10 hover:border-blue-400 dark:hover:border-blue-500/40 bg-white dark:bg-surface-container-lowest/80 hover:bg-slate-50/60 dark:hover:bg-surface-container-low/90 hover:shadow-card-elevation-hover dark:hover:shadow-glow-blue/20"
          ),
          error && "border-destructive/60 bg-destructive/5"
        )}
      >
        <input
          ref={inputRef}
          type="file"
          accept={accept}
          multiple={multiple}
          disabled={disabled || isUploading}
          className="hidden"
          onChange={(e) => {
            if (e.target.files) {
              validateAndAddFiles(e.target.files);
              e.target.value = "";
            }
          }}
        />

        {/* 1. Large Upload Icon Container */}
        <div
          className={cn(
            "flex size-16 sm:size-20 items-center justify-center rounded-2xl border transition-all duration-300 mb-5 sm:mb-6 shadow-xs",
            isDragOver
              ? "bg-blue-600 text-white border-blue-600 scale-110 shadow-glow-blue"
              : "bg-blue-50/90 dark:bg-blue-500/10 border-blue-100 dark:border-blue-500/20 text-blue-600 dark:text-blue-400 group-hover:scale-105 group-hover:border-blue-200 dark:group-hover:border-blue-500/30"
          )}
        >
          {isUploading ? (
            <Loader2 className="size-8 sm:size-9 animate-spin text-blue-600 dark:text-blue-400" />
          ) : (
            <CloudUpload className="size-8 sm:size-10 stroke-[1.75]" />
          )}
        </div>

        {/* 2. Heading */}
        <h3 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white transition-colors">
          {isDragOver ? "Drop files to upload" : "Drag & drop your files here"}
        </h3>

        {/* 3. Description */}
        <p className="text-xs sm:text-sm text-slate-600 dark:text-on-surface-variant max-w-md leading-relaxed mt-2 mb-6 sm:mb-7">
          Upload your documents from your device or simply drag and drop them here.
        </p>

        {/* 4. Uploading State or Large Primary Upload Button */}
        {isUploading ? (
          <div className="flex flex-col items-center gap-3 w-full max-w-xs my-2">
            <div className="w-full flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-slate-300">
              <span className="flex items-center gap-1.5">
                <Loader2 className="size-3.5 animate-spin text-blue-600 dark:text-blue-400" />
                Processing upload...
              </span>
              <span>{Math.round(uploadProgress)}%</span>
            </div>
            <Progress value={uploadProgress} className="h-2 w-full bg-slate-100 dark:bg-white/10" />
          </div>
        ) : (
          <Button
            type="button"
            disabled={disabled}
            onClick={handleTriggerFilePicker}
            className="w-[220px] sm:w-[240px] h-[54px] sm:h-[56px] rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] dark:bg-blue-600 dark:hover:bg-blue-500 text-white font-semibold text-base shadow-glow-blue border border-blue-700/80 dark:border-blue-400/40 transition-all hover:scale-[1.02] active:scale-[0.98] gap-2.5"
          >
            <Upload className="size-5 shrink-0 stroke-[2.25]" />
            <span>Upload Files</span>
          </Button>
        )}

        {/* 5. File Restrictions Subtext */}
        <div className="mt-6 flex flex-wrap items-center justify-center gap-2 text-xs font-medium text-slate-500 dark:text-slate-400">
          <span>{acceptedLabel}</span>
          <span className="text-slate-300 dark:text-slate-600">•</span>
          <span>Up to {maxSizeMB} MB per file</span>
          <span className="text-slate-300 dark:text-slate-600">•</span>
          <span>
            {maxFiles === 1 ? "Single file" : `Up to ${maxFiles} files`}
          </span>
        </div>
      </div>

      {/* Error Banner */}
      {error && (
        <div className="flex items-center gap-2.5 p-3.5 text-xs text-red-700 dark:text-red-400 bg-red-50 dark:bg-red-500/10 rounded-xl border border-red-200 dark:border-red-500/25 shadow-xs animate-in fade-in-50">
          <AlertCircle className="size-4 shrink-0 text-red-600 dark:text-red-400" />
          <span className="font-medium flex-1">{error}</span>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setError(null);
            }}
            className="text-red-600 dark:text-red-400 hover:text-red-800 dark:hover:text-red-300 text-xs font-semibold px-2 py-0.5 rounded hover:bg-red-100 dark:hover:bg-red-500/20 transition-colors"
          >
            Dismiss
          </button>
        </div>
      )}
    </div>
  );
}
