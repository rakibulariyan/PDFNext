"use client";

import React, { useState } from "react";
import {
  FileText,
  Download,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Image as ImageIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Dropzone } from "./Dropzone";
import { formatBytes } from "@/lib/utils";

interface RenderedPage {
  pageNumber: number;
  dataUrl: string;
}

export interface PdfToImageToolProps {
  format?: "jpg" | "png";
}

export function PdfToImageTool({ format = "jpg" }: PdfToImageToolProps) {
  const formatUpper = format.toUpperCase();
  const mimeType = format === "png" ? "image/png" : "image/jpeg";
  const fileExt = format === "png" ? "png" : "jpg";
  const [file, setFile] = useState<File | null>(null);
  const [renderedPages, setRenderedPages] = useState<RenderedPage[]>([]);
  const [isProcessing, setIsProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [statusMessage, setStatusMessage] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleFileSelected = async (files: File[]) => {
    if (files.length === 0) return;
    const selected = files[0];
    setErrorMessage(null);
    setRenderedPages([]);
    setFile(selected);

    setIsProcessing(true);
    setProgress(5);
    setStatusMessage("Loading PDF.js rendering engine...");

    try {
      // Dynamic import of PDF.js
      const pdfjsLib = await import("pdfjs-dist");
      pdfjsLib.GlobalWorkerOptions.workerSrc = `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/${pdfjsLib.version}/pdf.worker.min.js`;

      const arrayBuffer = await selected.arrayBuffer();
      const loadingTask = pdfjsLib.getDocument({ data: arrayBuffer });
      const pdfDoc = await loadingTask.promise;
      const totalPages = pdfDoc.numPages;

      const pages: RenderedPage[] = [];

      for (let i = 1; i <= totalPages; i++) {
        setStatusMessage(`Rendering page ${i} of ${totalPages} to high-res ${formatUpper}...`);
        const page = await pdfDoc.getPage(i);

        // 2x scale for crisp image output
        const viewport = page.getViewport({ scale: 2.0 });
        const canvas = document.createElement("canvas");
        const context = canvas.getContext("2d");

        canvas.width = viewport.width;
        canvas.height = viewport.height;

        if (context) {
          // Fill white background for PDF transparency
          context.fillStyle = "#ffffff";
          context.fillRect(0, 0, canvas.width, canvas.height);

          await page.render({
            canvasContext: context,
            viewport,
          }).promise;

          const dataUrl = format === "png"
            ? canvas.toDataURL(mimeType)
            : canvas.toDataURL(mimeType, 0.92);
          pages.push({ pageNumber: i, dataUrl });
        }

        setProgress(Math.round(10 + (i / totalPages) * 85));
      }

      setRenderedPages(pages);
      setProgress(100);
      setStatusMessage("All pages rendered!");
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to render PDF to images.";
      setErrorMessage(msg);
    } finally {
      setIsProcessing(false);
    }
  };

  const downloadSingleImage = (page: RenderedPage) => {
    if (!file) return;
    const baseName = file.name.replace(/\.pdf$/i, "");
    const link = document.createElement("a");
    link.href = page.dataUrl;
    link.download = `${baseName}_page_${page.pageNumber}.${fileExt}`;
    link.click();
  };

  const downloadAll = () => {
    renderedPages.forEach((page, index) => {
      setTimeout(() => {
        downloadSingleImage(page);
      }, index * 200);
    });
  };

  const resetAll = () => {
    setFile(null);
    setRenderedPages([]);
    setErrorMessage(null);
    setProgress(0);
  };

  return (
    <div className="w-full max-w-4xl mx-auto flex flex-col gap-6">
      {!file ? (
        <Dropzone
          accept="application/pdf"
          multiple={false}
          maxFiles={1}
          maxSizeMB={50}
          onFilesSelected={handleFileSelected}
        />
      ) : (
        <Card className="border shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between pb-3">
            <div className="flex items-center gap-2">
              <CardTitle className="text-base font-semibold">
                PDF to {formatUpper} Converter
              </CardTitle>
              <Badge variant="outline" className="text-xs">
                Local Memory Only
              </Badge>
            </div>
            <Button
              variant="ghost"
              size="sm"
              onClick={resetAll}
              disabled={isProcessing}
              className="text-xs text-muted-foreground hover:text-foreground"
            >
              Choose Different File
            </Button>
          </CardHeader>

          <CardContent className="flex flex-col gap-5">
            {/* File info */}
            <div className="flex items-center justify-between p-3.5 rounded-lg border bg-muted/20">
              <div className="flex items-center gap-3 min-w-0">
                <FileText className="size-5 text-primary shrink-0" />
                <div className="flex flex-col min-w-0">
                  <span className="truncate font-semibold text-foreground text-sm">
                    {file.name}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {formatBytes(file.size)}
                  </span>
                </div>
              </div>

              {renderedPages.length > 0 && (
                <Button size="sm" onClick={downloadAll}>
                  <Download className="size-3.5 mr-1" />
                  Download All ({renderedPages.length})
                </Button>
              )}
            </div>

            {/* Error Display */}
            {errorMessage && (
              <div className="flex items-center gap-2 p-3 text-xs text-destructive bg-destructive/10 rounded-md border border-destructive/20">
                <AlertCircle className="size-4 shrink-0" />
                <span>{errorMessage}</span>
              </div>
            )}

            {/* Progress */}
            {isProcessing && (
              <div className="flex flex-col gap-2">
                <div className="flex justify-between text-xs text-muted-foreground">
                  <span>{statusMessage}</span>
                  <span className="font-semibold">{progress}%</span>
                </div>
                <Progress value={progress} />
              </div>
            )}

            {/* Rendered Images Grid */}
            {renderedPages.length > 0 && (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4 max-h-[550px] overflow-y-auto p-4 rounded-xl border bg-muted/10">
                {renderedPages.map((page) => (
                  <div
                    key={page.pageNumber}
                    className="flex flex-col rounded-lg border bg-card p-3 shadow-2xs hover:border-primary/40 transition-colors"
                  >
                    <div className="flex items-center justify-between mb-2 text-xs">
                      <span className="font-semibold text-foreground">
                        Page {page.pageNumber}
                      </span>
                    </div>

                    <div className="aspect-[3/4] rounded-md overflow-hidden border bg-background mb-3 flex items-center justify-center">
                      <img
                        src={page.dataUrl}
                        alt={`Page ${page.pageNumber}`}
                        className="size-full object-contain"
                      />
                    </div>

                    <Button
                      size="sm"
                      variant="outline"
                      className="w-full text-xs"
                      onClick={() => downloadSingleImage(page)}
                    >
                      <Download className="size-3 mr-1" />
                      Save JPG
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
