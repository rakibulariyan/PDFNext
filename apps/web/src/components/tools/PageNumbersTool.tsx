"use client";

import React, { useState } from "react";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import {
  FileText,
  Download,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Hash,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { Dropzone } from "./Dropzone";
import { formatBytes } from "@/lib/utils";
import { ProcessingResultScreen } from "./ProcessingResultScreen";

export function PageNumbersTool() {
  const [file, setFile] = useState<File | null>(null);
  const [totalPages, setTotalPages] = useState<number>(0);
  const [format, setFormat] = useState<"page_of_total" | "page_slash_total" | "page_only" | "number_only">("page_of_total");
  const [position, setPosition] = useState<"bottom_center" | "bottom_right" | "bottom_left" | "top_center" | "top_right">("bottom_center");
  const [fontSize, setFontSize] = useState("10");

  const [isProcessing, setIsProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [statusMessage, setStatusMessage] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [downloadUrl, setDownloadUrl] = useState<string | null>(null);
  const [downloadFileName, setDownloadFileName] = useState("");
  const [numberedBuffer, setNumberedBuffer] = useState<ArrayBuffer | null>(null);
  const [numberedSizeBytes, setNumberedSizeBytes] = useState<number | undefined>(undefined);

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
        `Failed to parse "${selected.name}". Ensure it is a valid, unencrypted PDF.`
      );
    }
  };

  const handleAddPageNumbers = async () => {
    if (!file) return;

    setIsProcessing(true);
    setProgress(15);
    setStatusMessage("Embedding font and calculating page margins...");
    setErrorMessage(null);

    try {
      const buffer = await file.arrayBuffer();
      const doc = await PDFDocument.load(buffer);
      const font = await doc.embedFont(StandardFonts.Helvetica);
      const size = parseInt(fontSize, 10);
      const color = rgb(0.3, 0.3, 0.3);

      const pages = doc.getPages();
      const total = pages.length;

      for (let i = 0; i < total; i++) {
        const page = pages[i];
        const { width, height } = page.getSize();
        const pageNum = i + 1;

        let text = "";
        if (format === "page_of_total") text = `Page ${pageNum} of ${total}`;
        else if (format === "page_slash_total") text = `${pageNum} / ${total}`;
        else if (format === "page_only") text = `Page ${pageNum}`;
        else text = `${pageNum}`;

        const textWidth = font.widthOfTextAtSize(text, size);
        const margin = 28;

        let x = width / 2 - textWidth / 2;
        let y = margin;

        if (position === "bottom_right") {
          x = width - margin - textWidth;
          y = margin;
        } else if (position === "bottom_left") {
          x = margin;
          y = margin;
        } else if (position === "top_center") {
          x = width / 2 - textWidth / 2;
          y = height - margin;
        } else if (position === "top_right") {
          x = width - margin - textWidth;
          y = height - margin;
        }

        page.drawText(text, {
          x,
          y,
          size,
          font,
          color,
        });

        setProgress(Math.round(20 + ((i + 1) / total) * 70));
      }

      setStatusMessage("Saving numbered PDF...");
      setProgress(95);

      const pdfBytes = await doc.save();
      const rawBuffer = pdfBytes.buffer as ArrayBuffer;
      const blob = new Blob([rawBuffer], { type: "application/pdf" });
      const url = URL.createObjectURL(blob);

      setNumberedBuffer(rawBuffer);
      setNumberedSizeBytes(blob.size);
      setDownloadUrl(url);
      const baseName = file.name.replace(/\.pdf$/i, "");
      setDownloadFileName(`${baseName}_numbered.pdf`);
      setProgress(100);
      setStatusMessage("Page numbers applied successfully!");
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to add page numbers.";
      setErrorMessage(msg);
    } finally {
      setIsProcessing(false);
    }
  };

  const resetAll = () => {
    if (downloadUrl) URL.revokeObjectURL(downloadUrl);
    setFile(null);
    setTotalPages(0);
    setDownloadUrl(null);
    setNumberedBuffer(null);
    setNumberedSizeBytes(undefined);
    setErrorMessage(null);
    setProgress(0);
  };

  if (downloadUrl && file) {
    return (
      <ProcessingResultScreen
        title="Page Numbers Applied"
        statusDescription={`Inserted formatted page numbers across ${totalPages} pages of "${file.name}".`}
        downloadUrl={downloadUrl}
        downloadFileName={downloadFileName}
        originalFileName={file.name}
        pdfBuffer={numberedBuffer}
        fileSize={numberedSizeBytes}
        pageCount={totalPages}
        toolSlug="page-numbers"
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
                Page Numbering Options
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

            {/* Options */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="flex flex-col gap-2">
                <Label htmlFor="num-format" className="text-sm font-semibold">
                  Format
                </Label>
                <select
                  id="num-format"
                  value={format}
                  onChange={(e) => setFormat(e.target.value as any)}
                  disabled={isProcessing}
                  className="flex h-9 rounded-md border border-input bg-background px-3 py-1 text-sm shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <option value="page_of_total">Page 1 of {totalPages}</option>
                  <option value="page_slash_total">1 / {totalPages}</option>
                  <option value="page_only">Page 1</option>
                  <option value="number_only">1 (Just number)</option>
                </select>
              </div>

              <div className="flex flex-col gap-2">
                <Label htmlFor="num-pos" className="text-sm font-semibold">
                  Position
                </Label>
                <select
                  id="num-pos"
                  value={position}
                  onChange={(e) => setPosition(e.target.value as any)}
                  disabled={isProcessing}
                  className="flex h-9 rounded-md border border-input bg-background px-3 py-1 text-sm shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <option value="bottom_center">Bottom Center (Recommended)</option>
                  <option value="bottom_right">Bottom Right</option>
                  <option value="bottom_left">Bottom Left</option>
                  <option value="top_center">Top Center</option>
                  <option value="top_right">Top Right</option>
                </select>
              </div>

              <div className="flex flex-col gap-2">
                <Label htmlFor="num-size" className="text-sm font-semibold">
                  Font Size
                </Label>
                <select
                  id="num-size"
                  value={fontSize}
                  onChange={(e) => setFontSize(e.target.value)}
                  disabled={isProcessing}
                  className="flex h-9 rounded-md border border-input bg-background px-3 py-1 text-sm shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <option value="9">Small (9 pt)</option>
                  <option value="10">Standard (10 pt)</option>
                  <option value="12">Large (12 pt)</option>
                </select>
              </div>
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
                Applies standard ISO typographic numbering across all pages.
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
                      Download Numbered PDF
                    </a>
                  </Button>
                ) : (
                  <Button
                    size="lg"
                    onClick={handleAddPageNumbers}
                    disabled={isProcessing}
                    className="w-full sm:w-auto"
                  >
                    {isProcessing ? (
                      <>
                        <Loader2 className="size-4 mr-2 animate-spin" />
                        Numbering...
                      </>
                    ) : (
                      <>
                        <Hash className="size-4 mr-2" />
                        Add Page Numbers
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
