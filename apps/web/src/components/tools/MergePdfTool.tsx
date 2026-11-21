"use client";

import React, { useState } from "react";
import { PDFDocument } from "pdf-lib";
import {
  FileText,
  Trash2,
  ArrowUp,
  ArrowDown,
  Download,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Plus,
  RefreshCw,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Dropzone } from "./Dropzone";
import { formatBytes } from "@/lib/utils";

interface PdfItem {
  id: string;
  file: File;
  pageCount?: number;
}

export function MergePdfTool() {
  const [items, setItems] = useState<PdfItem[]>([]);
  const [isProcessing, setIsProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [statusMessage, setStatusMessage] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [downloadUrl, setDownloadUrl] = useState<string | null>(null);
  const [downloadFileName, setDownloadFileName] = useState("");

  const handleFilesAdded = async (files: File[]) => {
    setErrorMessage(null);
    setDownloadUrl(null);

    const newItems: PdfItem[] = [];

    for (const file of files) {
      const id = `${file.name}-${Date.now()}-${Math.random()}`;
      let pageCount: number | undefined;

      try {
        const arrayBuffer = await file.arrayBuffer();
        const doc = await PDFDocument.load(arrayBuffer, { ignoreEncryption: true });
        pageCount = doc.getPageCount();
      } catch {
        // Continue even if page count read fails
      }

      newItems.push({ id, file, pageCount });
    }

    setItems((prev) => [...prev, ...newItems]);
  };

  const moveItem = (index: number, direction: "up" | "down") => {
    const targetIndex = direction === "up" ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= items.length) return;

    const updated = [...items];
    const [moved] = updated.splice(index, 1);
    updated.splice(targetIndex, 0, moved);
    setItems(updated);
  };

  const removeItem = (id: string) => {
    setItems((prev) => prev.filter((item) => item.id !== id));
  };

  const clearAll = () => {
    if (downloadUrl) {
      URL.revokeObjectURL(downloadUrl);
    }
    setItems([]);
    setDownloadUrl(null);
    setErrorMessage(null);
    setProgress(0);
  };

  const handleMerge = async () => {
    if (items.length < 2) {
      setErrorMessage("Please select at least 2 PDF documents to merge.");
      return;
    }

    setIsProcessing(true);
    setProgress(5);
    setStatusMessage("Initializing client PDF merger...");
    setErrorMessage(null);

    try {
      const mergedPdf = await PDFDocument.create();
      const totalFiles = items.length;

      for (let i = 0; i < totalFiles; i++) {
        const item = items[i];
        setStatusMessage(`Reading "${item.file.name}" (${i + 1}/${totalFiles})...`);
        const fileBuffer = await item.file.arrayBuffer();

        const srcDoc = await PDFDocument.load(fileBuffer);
        const copiedPages = await mergedPdf.copyPages(
          srcDoc,
          srcDoc.getPageIndices()
        );

        copiedPages.forEach((page) => mergedPdf.addPage(page));

        const currentProgress = Math.round(((i + 1) / totalFiles) * 85);
        setProgress(currentProgress);
      }

      setStatusMessage("Finalizing merged PDF document...");
      setProgress(95);

      const mergedPdfBytes = await mergedPdf.save();
      const blob = new Blob([mergedPdfBytes.buffer as ArrayBuffer], { type: "application/pdf" });
      const url = URL.createObjectURL(blob);

      setDownloadUrl(url);
      setDownloadFileName(
        `merged_${new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19)}.pdf`
      );
      setProgress(100);
      setStatusMessage("Merge complete!");
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : "Failed to merge PDF files.";
      setErrorMessage(
        `Processing error: ${message}. Ensure none of the documents are encrypted with an open password.`
      );
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div className="w-full max-w-4xl mx-auto flex flex-col gap-6">
      {/* Upload Dropzone */}
      <Dropzone
        accept="application/pdf"
        multiple={true}
        maxFiles={20}
        maxSizeMB={50}
        onFilesSelected={handleFilesAdded}
      />

      {/* Selected Items List */}
      {items.length > 0 && (
        <Card className="border shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between pb-3">
            <div className="flex items-center gap-2">
              <CardTitle className="text-base font-semibold">
                Selected Documents ({items.length})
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

          <CardContent className="flex flex-col gap-2">
            <div className="divide-y rounded-md border bg-muted/10">
              {items.map((item, index) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between p-3 text-sm hover:bg-muted/30 transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-semibold text-muted-foreground">
                      {index + 1}
                    </span>
                    <FileText className="size-4 shrink-0 text-primary" />
                    <div className="flex flex-col min-w-0">
                      <span className="truncate font-medium text-foreground">
                        {item.file.name}
                      </span>
                      <span className="text-[11px] text-muted-foreground">
                        {formatBytes(item.file.size)}
                        {item.pageCount ? ` • ${item.pageCount} pages` : ""}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <Button
                      variant="ghost"
                      size="icon"
                      className="size-7"
                      onClick={() => moveItem(index, "up")}
                      disabled={index === 0 || isProcessing}
                      title="Move Up"
                    >
                      <ArrowUp className="size-3.5" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="size-7"
                      onClick={() => moveItem(index, "down")}
                      disabled={index === items.length - 1 || isProcessing}
                      title="Move Down"
                    >
                      <ArrowDown className="size-3.5" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="size-7 text-destructive hover:bg-destructive/10"
                      onClick={() => removeItem(item.id)}
                      disabled={isProcessing}
                      title="Remove"
                    >
                      <Trash2 className="size-3.5" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>

            {/* Error Display */}
            {errorMessage && (
              <div className="mt-3 flex items-center gap-2 p-3 text-xs text-destructive bg-destructive/10 rounded-md border border-destructive/20">
                <AlertCircle className="size-4 shrink-0" />
                <span>{errorMessage}</span>
              </div>
            )}

            {/* Progress / Status */}
            {isProcessing && (
              <div className="mt-3 flex flex-col gap-2">
                <div className="flex justify-between text-xs text-muted-foreground">
                  <span>{statusMessage}</span>
                  <span className="font-semibold">{progress}%</span>
                </div>
                <Progress value={progress} />
              </div>
            )}

            {/* Action Buttons */}
            <div className="mt-4 flex flex-col sm:flex-row items-center justify-between gap-3">
              <span className="text-xs text-muted-foreground">
                Drag or order documents in the sequence you want them joined.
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
                      Download Merged PDF
                    </a>
                  </Button>
                ) : (
                  <Button
                    size="lg"
                    onClick={handleMerge}
                    disabled={items.length < 2 || isProcessing}
                    className="w-full sm:w-auto"
                  >
                    {isProcessing ? (
                      <>
                        <Loader2 className="size-4 mr-2 animate-spin" />
                        Merging Locally...
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="size-4 mr-2" />
                        Merge {items.length} Files Now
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
