"use client";

import React, { useState } from "react";
import { PDFDocument, degrees } from "pdf-lib";
import {
  FileText,
  RotateCw,
  RotateCcw,
  Trash2,
  ArrowLeft,
  ArrowRight,
  Download,
  Loader2,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  Layers,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Dropzone } from "./Dropzone";
import { formatBytes } from "@/lib/utils";
import { ProcessingResultScreen } from "./ProcessingResultScreen";

interface PageItem {
  originalIndex: number;
  rotation: number; // 0, 90, 180, 270
}

export function OrganizePagesTool() {
  const [file, setFile] = useState<File | null>(null);
  const [pages, setPages] = useState<PageItem[]>([]);
  const [isProcessing, setIsProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [statusMessage, setStatusMessage] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [downloadUrl, setDownloadUrl] = useState<string | null>(null);
  const [downloadFileName, setDownloadFileName] = useState("");
  const [organizedBuffer, setOrganizedBuffer] = useState<ArrayBuffer | null>(null);
  const [organizedSizeBytes, setOrganizedSizeBytes] = useState<number | undefined>(undefined);

  const handleFileSelected = async (files: File[]) => {
    if (files.length === 0) return;
    const selected = files[0];
    setErrorMessage(null);
    setDownloadUrl(null);

    try {
      const buffer = await selected.arrayBuffer();
      const doc = await PDFDocument.load(buffer, { ignoreEncryption: true });
      const count = doc.getPageCount();

      const initialPages: PageItem[] = [];
      for (let i = 0; i < count; i++) {
        const page = doc.getPage(i);
        const rotationAngle = page.getRotation().angle || 0;
        initialPages.push({ originalIndex: i, rotation: rotationAngle });
      }

      setFile(selected);
      setPages(initialPages);
    } catch {
      setErrorMessage(
        `Failed to parse "${selected.name}". Ensure it is a valid, unencrypted PDF.`
      );
    }
  };

  const rotatePage = (index: number, delta: 90 | -90) => {
    setPages((prev) =>
      prev.map((p, i) => {
        if (i !== index) return p;
        const newRot = (p.rotation + delta + 360) % 360;
        return { ...p, rotation: newRot };
      })
    );
  };

  const movePage = (fromIndex: number, direction: "left" | "right") => {
    const toIndex = direction === "left" ? fromIndex - 1 : fromIndex + 1;
    if (toIndex < 0 || toIndex >= pages.length) return;

    setPages((prev) => {
      const updated = [...prev];
      const [item] = updated.splice(fromIndex, 1);
      updated.splice(toIndex, 0, item);
      return updated;
    });
  };

  const deletePage = (index: number) => {
    if (pages.length <= 1) {
      setErrorMessage("A PDF document must retain at least one page.");
      return;
    }
    setErrorMessage(null);
    setPages((prev) => prev.filter((_, i) => i !== index));
  };

  const rotateAll = (delta: 90 | -90) => {
    setPages((prev) =>
      prev.map((p) => ({
        ...p,
        rotation: (p.rotation + delta + 360) % 360,
      }))
    );
  };

  const handleSave = async () => {
    if (!file || pages.length === 0) return;

    setIsProcessing(true);
    setProgress(20);
    setStatusMessage("Loading original PDF...");
    setErrorMessage(null);

    try {
      const buffer = await file.arrayBuffer();
      const srcDoc = await PDFDocument.load(buffer);
      const newDoc = await PDFDocument.create();

      const total = pages.length;
      for (let i = 0; i < total; i++) {
        const item = pages[i];
        setStatusMessage(`Organizing page ${i + 1} of ${total}...`);
        const [copied] = await newDoc.copyPages(srcDoc, [item.originalIndex]);
        copied.setRotation(degrees(item.rotation));
        newDoc.addPage(copied);
        setProgress(Math.round(20 + ((i + 1) / total) * 60));
      }

      setStatusMessage("Saving organized document...");
      setProgress(90);

      const pdfBytes = await newDoc.save();
      const rawBuffer = pdfBytes.buffer as ArrayBuffer;
      const blob = new Blob([rawBuffer], { type: "application/pdf" });
      const url = URL.createObjectURL(blob);

      setOrganizedBuffer(rawBuffer);
      setOrganizedSizeBytes(blob.size);
      setDownloadUrl(url);
      const baseName = file.name.replace(/\.pdf$/i, "");
      setDownloadFileName(`${baseName}_organized.pdf`);
      setProgress(100);
      setStatusMessage("Document organized successfully!");
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : "Failed to organize PDF.";
      setErrorMessage(message);
    } finally {
      setIsProcessing(false);
    }
  };

  const resetAll = () => {
    if (downloadUrl) URL.revokeObjectURL(downloadUrl);
    setFile(null);
    setPages([]);
    setDownloadUrl(null);
    setOrganizedBuffer(null);
    setOrganizedSizeBytes(undefined);
    setErrorMessage(null);
    setProgress(0);
  };

  if (downloadUrl && file) {
    return (
      <ProcessingResultScreen
        title="Pages Organized Successfully"
        statusDescription={`Reordered, rotated, or organized ${pages.length} pages in "${file.name}".`}
        downloadUrl={downloadUrl}
        downloadFileName={downloadFileName}
        originalFileName={file.name}
        pdfBuffer={organizedBuffer}
        fileSize={organizedSizeBytes}
        pageCount={pages.length}
        toolSlug="organize-pages"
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
                Organize Pages ({pages.length})
              </CardTitle>
              <Badge variant="outline" className="text-xs">
                Local Memory Only
              </Badge>
            </div>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => rotateAll(90)}
                disabled={isProcessing}
                className="text-xs"
              >
                <RotateCw className="size-3 mr-1" /> Rotate All
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={resetAll}
                disabled={isProcessing}
                className="text-xs text-muted-foreground hover:text-foreground"
              >
                Choose Another
              </Button>
            </div>
          </CardHeader>

          <CardContent className="flex flex-col gap-6">
            {/* Page Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4 p-4 rounded-xl border bg-muted/10 max-h-[500px] overflow-y-auto">
              {pages.map((page, index) => (
                <div
                  key={`${page.originalIndex}-${index}`}
                  className="flex flex-col rounded-lg border bg-card p-3 shadow-2xs hover:border-primary/40 transition-colors"
                >
                  <div className="flex items-center justify-between mb-2 text-xs text-muted-foreground">
                    <span className="font-semibold text-foreground">
                      Page {index + 1}
                    </span>
                    <span className="text-[10px]">
                      (Orig #{page.originalIndex + 1})
                    </span>
                  </div>

                  {/* Thumbnail / Page Representation */}
                  <div className="relative flex aspect-[3/4] items-center justify-center rounded-md border bg-muted/30 p-2 overflow-hidden">
                    <div
                      className="flex flex-col items-center justify-center transition-transform duration-200"
                      style={{ transform: `rotate(${page.rotation}deg)` }}
                    >
                      <FileText className="size-10 text-primary/70" />
                      <span className="text-[11px] font-bold text-foreground mt-1">
                        {page.originalIndex + 1}
                      </span>
                    </div>

                    {page.rotation !== 0 && (
                      <span className="absolute bottom-1 right-1 text-[9px] font-mono bg-background/90 px-1 py-0.5 rounded border">
                        {page.rotation}°
                      </span>
                    )}
                  </div>

                  {/* Control Bar */}
                  <div className="flex items-center justify-between mt-2 pt-2 border-t">
                    <div className="flex items-center gap-1">
                      <Button
                        variant="ghost"
                        size="icon"
                        className="size-6 text-muted-foreground hover:text-foreground"
                        onClick={() => rotatePage(index, -90)}
                        title="Rotate Counter-Clockwise"
                      >
                        <RotateCcw className="size-3" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="size-6 text-muted-foreground hover:text-foreground"
                        onClick={() => rotatePage(index, 90)}
                        title="Rotate Clockwise"
                      >
                        <RotateCw className="size-3" />
                      </Button>
                    </div>

                    <div className="flex items-center gap-1">
                      <Button
                        variant="ghost"
                        size="icon"
                        className="size-6 text-muted-foreground hover:text-foreground"
                        onClick={() => movePage(index, "left")}
                        disabled={index === 0}
                        title="Move Left"
                      >
                        <ArrowLeft className="size-3" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="size-6 text-muted-foreground hover:text-foreground"
                        onClick={() => movePage(index, "right")}
                        disabled={index === pages.length - 1}
                        title="Move Right"
                      >
                        <ArrowRight className="size-3" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="size-6 text-destructive hover:bg-destructive/10"
                        onClick={() => deletePage(index)}
                        title="Delete Page"
                      >
                        <Trash2 className="size-3" />
                      </Button>
                    </div>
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

            {/* Bottom Actions */}
            <div className="pt-2 flex flex-col sm:flex-row items-center justify-between gap-3 border-t">
              <span className="text-xs text-muted-foreground">
                Reorder, rotate, or delete pages with zero server upload.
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
                      Download Organized PDF
                    </a>
                  </Button>
                ) : (
                  <Button
                    size="lg"
                    onClick={handleSave}
                    disabled={isProcessing || pages.length === 0}
                    className="w-full sm:w-auto"
                  >
                    {isProcessing ? (
                      <>
                        <Loader2 className="size-4 mr-2 animate-spin" />
                        Saving...
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="size-4 mr-2" />
                        Save Organized PDF ({pages.length} pages)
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
