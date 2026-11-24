"use client";

import React from "react";
import Link from "next/link";
import {
  CheckCircle2,
  Download,
  Printer,
  RotateCcw,
  Edit3,
  Minimize2,
  Scissors,
  FilePlus,
  Trash2,
  ExternalLink,
  Sparkles,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

interface DocumentReadyScreenProps {
  fileName: string;
  downloadUrl: string;
  downloadFileName: string;
  onUpdateDownloadFileName?: (name: string) => void;
  onContinueEditing: () => void;
  onStartOver: () => void;
  replacementCount: number;
  annotationCount: number;
}

export function DocumentReadyScreen({
  fileName,
  downloadUrl,
  downloadFileName,
  onUpdateDownloadFileName,
  onContinueEditing,
  onStartOver,
  replacementCount,
  annotationCount,
}: DocumentReadyScreenProps) {
  const handlePrint = () => {
    const printWindow = window.open(downloadUrl, "_blank");
    if (printWindow) {
      printWindow.focus();
      printWindow.print();
    }
  };

  return (
    <div className="flex flex-col gap-6 w-full max-w-4xl mx-auto py-6 animate-in fade-in duration-200">
      {/* Success Hero Header */}
      <Card className="border-emerald-500/30 bg-emerald-500/5 shadow-md overflow-hidden">
        <CardContent className="p-8 flex flex-col items-center text-center gap-4">
          <div className="size-16 rounded-full bg-emerald-500/10 flex items-center justify-center text-emerald-600 dark:text-emerald-400">
            <CheckCircle2 className="size-9" />
          </div>

          <div>
            <h2 className="text-xl font-bold text-foreground">Your Document is Ready!</h2>
            <p className="text-xs text-muted-foreground mt-1">
              Changes applied successfully • {replacementCount} text surgery operations • {annotationCount} layers embedded
            </p>
          </div>

          {/* Primary Action Buttons */}
          <div className="flex items-center gap-3 pt-2 flex-wrap justify-center">
            <Button
              size="lg"
              className="bg-emerald-600 hover:bg-emerald-700 text-white font-semibold gap-2 shadow-md h-11 px-6 text-sm"
              asChild
            >
              <a href={downloadUrl} download={downloadFileName}>
                <Download className="size-4" /> Download Edited PDF
              </a>
            </Button>

            <Button
              variant="outline"
              size="lg"
              onClick={handlePrint}
              className="h-11 px-4 text-sm gap-2"
              title="Print document directly"
            >
              <Printer className="size-4 text-muted-foreground" /> Print
            </Button>

            <Button
              variant="outline"
              size="lg"
              onClick={onContinueEditing}
              className="h-11 px-5 text-sm gap-2 border-primary/40 text-primary hover:bg-primary/10"
              title="Continue editing the modified document"
            >
              <Edit3 className="size-4" /> Back to Editing
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Continuation Pipeline: Related Tools */}
      <div className="flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-foreground flex items-center gap-1.5">
            <Sparkles className="size-4 text-primary" /> Continue with Other PDF Tools
          </h3>
          <span className="text-xs text-muted-foreground">Seamless next steps for your document</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <Link
            href="/tools/compress-pdf"
            className="flex items-center gap-3 p-3.5 rounded-xl border bg-card hover:bg-muted/50 transition-all shadow-sm group"
          >
            <div className="size-9 rounded-lg bg-blue-500/10 flex items-center justify-center text-blue-600 dark:text-blue-400 group-hover:scale-105 transition-transform">
              <Minimize2 className="size-4" />
            </div>
            <div className="flex flex-col">
              <span className="text-xs font-semibold text-foreground">Compress PDF</span>
              <span className="text-[11px] text-muted-foreground">Reduce file size</span>
            </div>
          </Link>

          <Link
            href="/tools/split-pdf"
            className="flex items-center gap-3 p-3.5 rounded-xl border bg-card hover:bg-muted/50 transition-all shadow-sm group"
          >
            <div className="size-9 rounded-lg bg-purple-500/10 flex items-center justify-center text-purple-600 dark:text-purple-400 group-hover:scale-105 transition-transform">
              <Scissors className="size-4" />
            </div>
            <div className="flex flex-col">
              <span className="text-xs font-semibold text-foreground">Extract / Split</span>
              <span className="text-[11px] text-muted-foreground">Extract specific pages</span>
            </div>
          </Link>

          <Link
            href="/tools/merge-pdf"
            className="flex items-center gap-3 p-3.5 rounded-xl border bg-card hover:bg-muted/50 transition-all shadow-sm group"
          >
            <div className="size-9 rounded-lg bg-emerald-500/10 flex items-center justify-center text-emerald-600 dark:text-emerald-400 group-hover:scale-105 transition-transform">
              <FilePlus className="size-4" />
            </div>
            <div className="flex flex-col">
              <span className="text-xs font-semibold text-foreground">Merge PDF</span>
              <span className="text-[11px] text-muted-foreground">Combine with other files</span>
            </div>
          </Link>
        </div>
      </div>

      {/* Document Clean Up & Reset */}
      <div className="flex items-center justify-between pt-2 border-t text-xs text-muted-foreground flex-wrap gap-2">
        <div className="flex items-center gap-2">
          <span>Output file:</span>
          {onUpdateDownloadFileName ? (
            <input
              type="text"
              value={downloadFileName}
              onChange={(e) => onUpdateDownloadFileName(e.target.value)}
              className="font-mono text-foreground font-medium text-xs bg-muted/50 border rounded px-1.5 py-0.5 outline-none focus:ring-1 focus:ring-primary w-48 sm:w-64"
              title="Click to rename download file"
            />
          ) : (
            <span className="font-mono text-foreground font-medium">{downloadFileName || fileName}</span>
          )}
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={onStartOver}
            className="hover:text-foreground flex items-center gap-1 font-medium transition-colors"
          >
            <RotateCcw className="size-3.5" /> Edit Another Document
          </button>
        </div>
      </div>
    </div>
  );
}
