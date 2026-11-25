"use client";

import React, { useState } from "react";
import { PDFDocument, StandardFonts, rgb, degrees } from "pdf-lib";
import {
  FileText,
  Download,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Stamp,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { Dropzone } from "./Dropzone";
import { formatBytes } from "@/lib/utils";
import { ProcessingResultScreen } from "./ProcessingResultScreen";

export function WatermarkPdfTool() {
  const [file, setFile] = useState<File | null>(null);
  const [totalPages, setTotalPages] = useState<number>(0);
  const [watermarkText, setWatermarkText] = useState("CONFIDENTIAL");
  const [opacity, setOpacity] = useState("0.25");
  const [angle, setAngle] = useState("45");
  const [fontSize, setFontSize] = useState("48");
  const [color, setColor] = useState<"gray" | "red" | "blue">("gray");

  const [isProcessing, setIsProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [statusMessage, setStatusMessage] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [downloadUrl, setDownloadUrl] = useState<string | null>(null);
  const [downloadFileName, setDownloadFileName] = useState("");
  const [watermarkedBuffer, setWatermarkedBuffer] = useState<ArrayBuffer | null>(null);
  const [watermarkedSizeBytes, setWatermarkedSizeBytes] = useState<number | undefined>(undefined);

  const handleFileSelected = async (files: File[]) => {
    if (files.length === 0) return;
    const selected = files[0];
    setErrorMessage(null);
    setDownloadUrl(null);

    try {
      const buffer = await selected.arrayBuffer();
      const doc = await PDFDocument.load(buffer, { ignoreEncryption: true });
      setFile(selected);
      setTotalPages(doc.getPageCount());
    } catch {
      setErrorMessage(
        `Failed to parse "${selected.name}". The document might be corrupted or encrypted.`
      );
    }
  };

  const handleApplyWatermark = async () => {
    if (!file || !watermarkText.trim()) return;

    setIsProcessing(true);
    setProgress(15);
    setStatusMessage("Loading PDF and font...");
    setErrorMessage(null);

    try {
      const buffer = await file.arrayBuffer();
      const doc = await PDFDocument.load(buffer);
      const font = await doc.embedFont(StandardFonts.HelveticaBold);

      const parsedOpacity = parseFloat(opacity);
      const parsedAngle = parseInt(angle, 10);
      const parsedSize = parseInt(fontSize, 10);

      const colorMap = {
        gray: rgb(0.5, 0.5, 0.5),
        red: rgb(0.85, 0.1, 0.1),
        blue: rgb(0.1, 0.3, 0.85),
      };
      const watermarkColor = colorMap[color];

      const pages = doc.getPages();
      const total = pages.length;

      for (let i = 0; i < total; i++) {
        const page = pages[i];
        const { width, height } = page.getSize();
        const textWidth = font.widthOfTextAtSize(watermarkText, parsedSize);
        const textHeight = font.heightAtSize(parsedSize);

        // Center calculation
        const x = width / 2 - textWidth / 2;
        const y = height / 2 - textHeight / 2;

        page.drawText(watermarkText, {
          x,
          y,
          size: parsedSize,
          font,
          color: watermarkColor,
          opacity: parsedOpacity,
          rotate: degrees(parsedAngle),
        });

        setProgress(Math.round(20 + ((i + 1) / total) * 70));
      }

      setStatusMessage("Saving watermarked document...");
      setProgress(95);

      const pdfBytes = await doc.save();
      const rawBuffer = pdfBytes.buffer as ArrayBuffer;
      const blob = new Blob([rawBuffer], { type: "application/pdf" });
      const url = URL.createObjectURL(blob);

      setWatermarkedBuffer(rawBuffer);
      setWatermarkedSizeBytes(blob.size);
      setDownloadUrl(url);
      const baseName = file.name.replace(/\.pdf$/i, "");
      setDownloadFileName(`${baseName}_watermarked.pdf`);
      setProgress(100);
      setStatusMessage("Watermark applied successfully!");
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : "Failed to apply watermark.";
      setErrorMessage(message);
    } finally {
      setIsProcessing(false);
    }
  };

  const resetAll = () => {
    if (downloadUrl) URL.revokeObjectURL(downloadUrl);
    setFile(null);
    setTotalPages(0);
    setDownloadUrl(null);
    setWatermarkedBuffer(null);
    setWatermarkedSizeBytes(undefined);
    setErrorMessage(null);
    setProgress(0);
  };

  if (downloadUrl && file) {
    return (
      <ProcessingResultScreen
        title="Watermark Applied Successfully"
        statusDescription={`Stamped "${watermarkText}" across all ${totalPages} pages of "${file.name}".`}
        downloadUrl={downloadUrl}
        downloadFileName={downloadFileName}
        originalFileName={file.name}
        pdfBuffer={watermarkedBuffer}
        fileSize={watermarkedSizeBytes}
        pageCount={totalPages}
        toolSlug="watermark-pdf"
        onUpdateDownloadFileName={setDownloadFileName}
        onStartOver={resetAll}
        onContinueEditing={() => setDownloadUrl(null)}
      />
    );
  }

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
                Watermark Settings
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
            <div className="flex items-center gap-3 p-3.5 rounded-lg border bg-muted/20">
              <FileText className="size-5 text-primary" />
              <div className="flex flex-col min-w-0">
                <span className="truncate font-semibold text-foreground text-sm">
                  {file.name}
                </span>
                <span className="text-xs text-muted-foreground">
                  {formatBytes(file.size)} • {totalPages} Pages
                </span>
              </div>
            </div>

            {/* Watermark Controls */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="flex flex-col gap-2">
                <Label htmlFor="wm-text" className="text-sm font-semibold">
                  Watermark Text
                </Label>
                <Input
                  id="wm-text"
                  value={watermarkText}
                  onChange={(e) => setWatermarkText(e.target.value)}
                  placeholder="e.g. CONFIDENTIAL, DRAFT"
                  disabled={isProcessing}
                />
              </div>

              <div className="flex flex-col gap-2">
                <Label htmlFor="wm-color" className="text-sm font-semibold">
                  Color
                </Label>
                <select
                  id="wm-color"
                  value={color}
                  onChange={(e) => setColor(e.target.value as "gray" | "red" | "blue")}
                  disabled={isProcessing}
                  className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <option value="gray">Neutral Gray</option>
                  <option value="red">Warning Red</option>
                  <option value="blue">Corporate Blue</option>
                </select>
              </div>

              <div className="flex flex-col gap-2">
                <Label htmlFor="wm-opacity" className="text-sm font-semibold">
                  Opacity
                </Label>
                <select
                  id="wm-opacity"
                  value={opacity}
                  onChange={(e) => setOpacity(e.target.value)}
                  disabled={isProcessing}
                  className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <option value="0.10">10% (Very subtle)</option>
                  <option value="0.25">25% (Standard)</option>
                  <option value="0.50">50% (Prominent)</option>
                  <option value="0.75">75% (Opaque)</option>
                </select>
              </div>

              <div className="flex flex-col gap-2">
                <Label htmlFor="wm-angle" className="text-sm font-semibold">
                  Orientation Angle
                </Label>
                <select
                  id="wm-angle"
                  value={angle}
                  onChange={(e) => setAngle(e.target.value)}
                  disabled={isProcessing}
                  className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <option value="45">45° Diagonal</option>
                  <option value="0">0° Horizontal</option>
                  <option value="90">90° Vertical</option>
                  <option value="-45">-45° Reverse Diagonal</option>
                </select>
              </div>
            </div>

            {/* Error Message */}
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
                Applies font-embedded vector watermark on all {totalPages} pages.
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
                      Download Watermarked PDF
                    </a>
                  </Button>
                ) : (
                  <Button
                    size="lg"
                    onClick={handleApplyWatermark}
                    disabled={isProcessing || !watermarkText.trim()}
                    className="w-full sm:w-auto"
                  >
                    {isProcessing ? (
                      <>
                        <Loader2 className="size-4 mr-2 animate-spin" />
                        Stamping...
                      </>
                    ) : (
                      <>
                        <Stamp className="size-4 mr-2" />
                        Apply Watermark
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
