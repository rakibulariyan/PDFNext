"use client";

import React, { useState } from "react";
import { PDFDocument } from "pdf-lib";
import {
  ImageIcon,
  ArrowUp,
  ArrowDown,
  Trash2,
  Download,
  Loader2,
  CheckCircle2,
  AlertCircle,
  FileCheck,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { Dropzone } from "./Dropzone";
import { formatBytes } from "@/lib/utils";
import { ProcessingResultScreen } from "./ProcessingResultScreen";

interface ImageItem {
  id: string;
  file: File;
  previewUrl: string;
}

export interface ImageToPdfToolProps {
  variant?: "jpg" | "png";
  toolSlug?: string;
}

export function ImageToPdfTool({ variant = "jpg", toolSlug }: ImageToPdfToolProps) {
  const resolvedSlug = toolSlug || (variant === "png" ? "png-to-pdf" : "jpg-to-pdf");
  const acceptStr = variant === "png" ? "image/png,.png" : "image/jpeg,.jpg,.jpeg";
  const formatLabel = variant === "png" ? "PNG" : "JPG";
  const [images, setImages] = useState<ImageItem[]>([]);
  const [orientation, setOrientation] = useState<"fit" | "portrait" | "landscape">("fit");
  const [isProcessing, setIsProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [statusMessage, setStatusMessage] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [downloadUrl, setDownloadUrl] = useState<string | null>(null);
  const [downloadFileName, setDownloadFileName] = useState("");
  const [convertedBuffer, setConvertedBuffer] = useState<ArrayBuffer | null>(null);
  const [convertedSizeBytes, setConvertedSizeBytes] = useState<number | undefined>(undefined);

  const handleImagesSelected = (files: File[]) => {
    setErrorMessage(null);
    setDownloadUrl(null);

    const newItems = files.map((file) => ({
      id: `${file.name}-${Date.now()}-${Math.random()}`,
      file,
      previewUrl: URL.createObjectURL(file),
    }));

    setImages((prev) => [...prev, ...newItems]);
  };

  const moveImage = (index: number, direction: "up" | "down") => {
    const target = direction === "up" ? index - 1 : index + 1;
    if (target < 0 || target >= images.length) return;

    setImages((prev) => {
      const updated = [...prev];
      const [item] = updated.splice(index, 1);
      updated.splice(target, 0, item);
      return updated;
    });
  };

  const removeImage = (index: number) => {
    setImages((prev) => {
      const target = prev[index];
      if (target?.previewUrl) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((_, i) => i !== index);
    });
  };

  const clearAll = () => {
    images.forEach((img) => URL.revokeObjectURL(img.previewUrl));
    if (downloadUrl) URL.revokeObjectURL(downloadUrl);
    setImages([]);
    setDownloadUrl(null);
    setConvertedBuffer(null);
    setConvertedSizeBytes(undefined);
    setErrorMessage(null);
    setProgress(0);
  };

  const handleConvert = async () => {
    if (images.length === 0) return;

    setIsProcessing(true);
    setProgress(10);
    setStatusMessage("Creating PDF document...");
    setErrorMessage(null);

    try {
      const doc = await PDFDocument.create();
      const total = images.length;

      for (let i = 0; i < total; i++) {
        const item = images[i];
        setStatusMessage(`Processing image ${i + 1} of ${total}...`);

        const buffer = await item.file.arrayBuffer();
        let embeddedImage;

        const isPng = item.file.type.includes("png") || item.file.name.toLowerCase().endsWith(".png");

        if (isPng) {
          embeddedImage = await doc.embedPng(buffer);
        } else {
          embeddedImage = await doc.embedJpg(buffer);
        }

        const imgWidth = embeddedImage.width;
        const imgHeight = embeddedImage.height;

        let pageWidth = imgWidth;
        let pageHeight = imgHeight;

        if (orientation === "portrait") {
          pageWidth = 595.28; // Standard A4 portrait
          pageHeight = 841.89;
        } else if (orientation === "landscape") {
          pageWidth = 841.89; // Standard A4 landscape
          pageHeight = 595.28;
        }

        const page = doc.addPage([pageWidth, pageHeight]);

        if (orientation === "fit") {
          page.drawImage(embeddedImage, {
            x: 0,
            y: 0,
            width: imgWidth,
            height: imgHeight,
          });
        } else {
          // Fit proportionally into A4
          const scale = Math.min(
            (pageWidth - 40) / imgWidth,
            (pageHeight - 40) / imgHeight
          );
          const scaledWidth = imgWidth * scale;
          const scaledHeight = imgHeight * scale;

          page.drawImage(embeddedImage, {
            x: (pageWidth - scaledWidth) / 2,
            y: (pageHeight - scaledHeight) / 2,
            width: scaledWidth,
            height: scaledHeight,
          });
        }

        setProgress(Math.round(10 + ((i + 1) / total) * 80));
      }

      setStatusMessage("Finalizing PDF...");
      setProgress(95);

      const pdfBytes = await doc.save();
      const rawBuffer = pdfBytes.buffer as ArrayBuffer;
      const blob = new Blob([rawBuffer], { type: "application/pdf" });
      const url = URL.createObjectURL(blob);

      setConvertedBuffer(rawBuffer);
      setConvertedSizeBytes(blob.size);
      setDownloadUrl(url);
      setDownloadFileName(
        `${variant}_to_pdf_${new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19)}.pdf`
      );
      setProgress(100);
      setStatusMessage("Conversion complete!");
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : "Failed to convert images.";
      setErrorMessage(message);
    } finally {
      setIsProcessing(false);
    }
  };

  if (downloadUrl && images.length > 0) {
    return (
      <ProcessingResultScreen
        title={`${formatLabel} Images Converted to PDF`}
        statusDescription={`Successfully compiled ${images.length} ${formatLabel} ${images.length === 1 ? "image" : "images"} into a single PDF.`}
        downloadUrl={downloadUrl}
        downloadFileName={downloadFileName}
        pdfBuffer={convertedBuffer}
        fileSize={convertedSizeBytes}
        pageCount={images.length}
        toolSlug={resolvedSlug}
        onUpdateDownloadFileName={setDownloadFileName}
        onStartOver={clearAll}
        onContinueEditing={() => setDownloadUrl(null)}
      />
    );
  }

  return (
    <div className="w-full max-w-4xl mx-auto flex flex-col gap-6">
      <Dropzone
        accept={acceptStr}
        multiple={true}
        maxFiles={30}
        maxSizeMB={30}
        onFilesSelected={handleImagesSelected}
      />

      {images.length > 0 && (
        <Card className="border shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between pb-3">
            <div className="flex items-center gap-2">
              <CardTitle className="text-base font-semibold">
                Selected Images ({images.length})
              </CardTitle>
              <Badge variant="outline" className="text-xs">
                Local Memory Only
              </Badge>
            </div>
            <Button
              variant="ghost"
              size="sm"
              onClick={clearAll}
              disabled={isProcessing}
              className="text-xs text-muted-foreground hover:text-destructive"
            >
              Clear All
            </Button>
          </CardHeader>

          <CardContent className="flex flex-col gap-5">
            {/* Options */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4 p-4 rounded-lg border bg-muted/10">
              <div className="flex flex-col gap-1">
                <Label htmlFor="page-layout" className="text-sm font-semibold">
                  Page Dimensions
                </Label>
                <p className="text-xs text-muted-foreground">
                  Choose how each image fits onto PDF pages.
                </p>
              </div>

              <select
                id="page-layout"
                value={orientation}
                onChange={(e) =>
                  setOrientation(e.target.value as "fit" | "portrait" | "landscape")
                }
                disabled={isProcessing}
                className="flex h-9 rounded-md border border-input bg-background px-3 py-1 text-sm shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:w-52"
              >
                <option value="fit">Fit to Image Size</option>
                <option value="portrait">Standard A4 Portrait</option>
                <option value="landscape">Standard A4 Landscape</option>
              </select>
            </div>

            {/* Image List */}
            <div className="divide-y rounded-md border bg-muted/10">
              {images.map((item, index) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between p-3 text-sm hover:bg-muted/30 transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-semibold text-muted-foreground">
                      {index + 1}
                    </span>
                    <div className="size-10 rounded-md border overflow-hidden bg-background shrink-0">
                      <img
                        src={item.previewUrl}
                        alt={item.file.name}
                        className="size-full object-cover"
                      />
                    </div>
                    <div className="flex flex-col min-w-0">
                      <span className="truncate font-medium text-foreground">
                        {item.file.name}
                      </span>
                      <span className="text-[11px] text-muted-foreground">
                        {formatBytes(item.file.size)}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <Button
                      variant="ghost"
                      size="icon"
                      className="size-7"
                      onClick={() => moveImage(index, "up")}
                      disabled={index === 0 || isProcessing}
                    >
                      <ArrowUp className="size-3.5" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="size-7"
                      onClick={() => moveImage(index, "down")}
                      disabled={index === images.length - 1 || isProcessing}
                    >
                      <ArrowDown className="size-3.5" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="size-7 text-destructive hover:bg-destructive/10"
                      onClick={() => removeImage(index)}
                      disabled={isProcessing}
                    >
                      <Trash2 className="size-3.5" />
                    </Button>
                  </div>
                </div>
              ))}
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

            {/* Actions */}
            <div className="pt-2 flex flex-col sm:flex-row items-center justify-between gap-3 border-t">
              <span className="text-xs text-muted-foreground">
                All image processing runs in your browser.
              </span>

              <div className="flex items-center gap-2 w-full sm:w-auto">
                {downloadUrl ? (
                  <Button
                    size="lg"
                    className="w-full sm:w-auto bg-success hover:bg-success/90 text-success-foreground"
                    asChild
                  >
                    <a href={downloadUrl} download={downloadFileName}>
                      <Download className="size-4 mr-2" />
                      Download PDF
                    </a>
                  </Button>
                ) : (
                  <Button
                    size="lg"
                    onClick={handleConvert}
                    disabled={images.length === 0 || isProcessing}
                    className="w-full sm:w-auto"
                  >
                    {isProcessing ? (
                      <>
                        <Loader2 className="size-4 mr-2 animate-spin" />
                        Converting...
                      </>
                    ) : (
                      <>
                        <FileCheck className="size-4 mr-2" />
                        Convert {images.length} Images to PDF
                      </>
                    )}
                  </Button>
                )}
              </div>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
