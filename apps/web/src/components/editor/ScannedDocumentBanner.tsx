"use client";

import React from "react";
import { AlertTriangle, FileSearch } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";

interface ScannedDocumentBannerProps {
  pageNumber: number;
}

export function ScannedDocumentBanner({ pageNumber }: ScannedDocumentBannerProps) {
  return (
    <Alert className="border-amber-500/30 bg-amber-500/5 text-amber-900 dark:text-amber-200 shadow-xs animate-in fade-in duration-150">
      <AlertTriangle className="size-4 text-amber-600 dark:text-amber-400 shrink-0" />
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 w-full">
        <div className="flex flex-col gap-0.5">
          <AlertTitle className="text-xs font-semibold text-amber-800 dark:text-amber-300">
            Scanned document detected on page {pageNumber}
          </AlertTitle>
          <AlertDescription className="text-xs text-amber-700/90 dark:text-amber-300/80 leading-relaxed">
            This page contains raster scanned image pixels without underlying vector text streams.
            Direct in-place text editing requires Optical Character Recognition (OCR) pre-processing.
            You can still add new text, sign, annotate, or place whiteout over this page.
          </AlertDescription>
        </div>

        <Button
          variant="outline"
          size="sm"
          className="h-7 text-xs shrink-0 border-amber-500/30 text-amber-800 dark:text-amber-200 hover:bg-amber-500/10"
          onClick={() => {
            alert(
              "OCR Text Recognition Engine: In MVP, heavy OCR is excluded to maintain strict VPS RAM constraints (Rule 4 GB RAM VPS). For now, use the 'Add Text' or 'Whiteout' tools to modify scanned sheets."
            );
          }}
        >
          <FileSearch className="size-3.5 mr-1" /> Learn about OCR
        </Button>
      </div>
    </Alert>
  );
}
