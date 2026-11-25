"use client";

import React, { useState } from "react";
import { PDFDocument } from "pdf-lib";
import {
  FileText,
  Download,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Scissors,
  RefreshCw,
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

export function SplitPdfTool() {
  const [file, setFile] = useState<File | null>(null);
  const [totalPages, setTotalPages] = useState<number>(0);
  const [rangeInput, setRangeInput] = useState<string>("");
  const [isProcessing, setIsProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [statusMessage, setStatusMessage] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [downloadUrl, setDownloadUrl] = useState<string | null>(null);
  const [downloadFileName, setDownloadFileName] = useState("");
  const [splitPdfBuffer, setSplitPdfBuffer] = useState<ArrayBuffer | null>(null);
  const [splitSizeBytes, setSplitSizeBytes] = useState<number | undefined>(undefined);
  const [extractedPagesCount, setExtractedPagesCount] = useState<number>(0);

  const handleFileSelected = async (files: File[]) => {
    if (files.length === 0) return;
    const selected = files[0];
    setErrorMessage(null);
    setDownloadUrl(null);

    try {
      const buffer = await selected.arrayBuffer();
      const doc = await PDFDocument.load(buffer, { ignoreEncryption: true });
      const pages = doc.getPageCount();
      setFile(selected);
      setTotalPages(pages);
      setRangeInput(`1-${Math.min(pages, 3)}`);
    } catch {
      setErrorMessage(
        `Failed to parse "${selected.name}". The document might be corrupted or encrypted with a password.`
      );
    }
  };

  const parsePageRanges = (input: string, maxPages: number): number[] => {
    const indices: Set<number> = new Set();
    const parts = input.split(",").map((p) => p.trim()).filter(Boolean);

    for (const part of parts) {
      if (part.includes("-")) {
        const [startStr, endStr] = part.split("-").map((s) => s.trim());
        const start = parseInt(startStr, 10);
        const end = parseInt(endStr, 10);

        if (isNaN(start) || isNaN(end) || start < 1 || end > maxPages || start > end) {
          throw new Error(
            `Invalid range "${part}". Pages must be between 1 and ${maxPages}.`
          );
        }

        for (let i = start; i <= end; i++) {
          indices.add(i - 1); // 0-based
        }
      } else {
        const page = parseInt(part, 10);
        if (isNaN(page) || page < 1 || page > maxPages) {
          throw new Error(
            `Invalid page number "${part}". Must be between 1 and ${maxPages}.`
          );
        }
        indices.add(page - 1);
      }
    }

    return Array.from(indices).sort((a, b) => a - b);
  };

  const handleExtract = async () => {
    if (!file || totalPages === 0) return;

    setIsProcessing(true);
    setProgress(15);
    setStatusMessage("Validating page selections...");
    setErrorMessage(null);

    try {
      const pageIndices = parsePageRanges(rangeInput, totalPages);
      if (pageIndices.length === 0) {
        throw new Error("Please specify at least one page to extract.");
      }

      setStatusMessage(`Extracting ${pageIndices.length} pages...`);
      setProgress(40);

      const buffer = await file.arrayBuffer();
      const srcDoc = await PDFDocument.load(buffer);
      const newDoc = await PDFDocument.create();

      const copiedPages = await newDoc.copyPages(srcDoc, pageIndices);
      copiedPages.forEach((p) => newDoc.addPage(p));

      setProgress(80);
      setStatusMessage("Generating extracted PDF...");

      const pdfBytes = await newDoc.save();
      const rawBuffer = pdfBytes.buffer as ArrayBuffer;
      const blob = new Blob([rawBuffer], { type: "application/pdf" });
      const url = URL.createObjectURL(blob);

      setSplitPdfBuffer(rawBuffer);
      setSplitSizeBytes(blob.size);
      setExtractedPagesCount(pageIndices.length);
      setDownloadUrl(url);
      const baseName = file.name.replace(/\.pdf$/i, "");
      setDownloadFileName(`${baseName}_extracted.pdf`);
      setProgress(100);
      setStatusMessage("Extraction completed successfully!");
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : "Failed to extract pages.";
      setErrorMessage(message);
    } finally {
      setIsProcessing(false);
    }
  };

  const resetAll = () => {
    if (downloadUrl) {
      URL.revokeObjectURL(downloadUrl);
    }
    setFile(null);
    setTotalPages(0);
    setRangeInput("");
    setDownloadUrl(null);
    setSplitPdfBuffer(null);
    setSplitSizeBytes(undefined);
    setExtractedPagesCount(0);
    setErrorMessage(null);
    setProgress(0);
  };

  if (downloadUrl && file) {
    return (
      <ProcessingResultScreen
        title="Extracted PDF is Ready"
        statusDescription={`Extracted ${extractedPagesCount} ${extractedPagesCount === 1 ? "page" : "pages"} from "${file.name}".`}
        downloadUrl={downloadUrl}
        downloadFileName={downloadFileName}
        originalFileName={file.name}
        pdfBuffer={splitPdfBuffer}
        fileSize={splitSizeBytes}
        pageCount={extractedPagesCount}
        toolSlug="split-pdf"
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
                Split Document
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
            {/* File Info Bar */}
            <div className="flex items-center justify-between p-3.5 rounded-lg border bg-muted/20">
              <div className="flex items-center gap-3 min-w-0">
                <div className="flex size-9 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
                  <FileText className="size-5" />
                </div>
                <div className="flex flex-col min-w-0">
                  <span className="truncate font-semibold text-foreground text-sm">
                    {file.name}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {formatBytes(file.size)} • {totalPages} Total Pages
                  </span>
                </div>
              </div>
            </div>

            {/* Range Input Section */}
            <div className="flex flex-col gap-2">
              <Label htmlFor="page-range" className="text-sm font-semibold">
                Pages to Extract
              </Label>
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                <Input
                  id="page-range"
                  placeholder={`e.g. 1-3, 5, 8 (Max: ${totalPages})`}
                  value={rangeInput}
                  onChange={(e) => setRangeInput(e.target.value)}
                  disabled={isProcessing}
                  className="flex-1 font-mono text-sm"
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setRangeInput(`1-${totalPages}`)}
                  disabled={isProcessing}
                  className="text-xs shrink-0"
                >
                  All ({totalPages})
                </Button>
              </div>
              <p className="text-[11px] text-muted-foreground">
                Enter comma-separated single pages (e.g. <code>1, 3, 5</code>) or ranges (e.g. <code>2-7</code>).
              </p>
            </div>

            {/* Error Message */}
            {errorMessage && (
              <div className="flex items-center gap-2 p-3 text-xs text-destructive bg-destructive/10 rounded-md border border-destructive/20">
                <AlertCircle className="size-4 shrink-0" />
                <span>{errorMessage}</span>
              </div>
            )}

            {/* Progress Bar */}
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
                Zero upload. Processing takes place locally in your browser.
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
                      Download Extracted PDF
                    </a>
                  </Button>
                ) : (
                  <Button
                    size="lg"
                    onClick={handleExtract}
                    disabled={isProcessing || !rangeInput.trim()}
                    className="w-full sm:w-auto"
                  >
                    {isProcessing ? (
                      <>
                        <Loader2 className="size-4 mr-2 animate-spin" />
                        Extracting...
                      </>
                    ) : (
                      <>
                        <Scissors className="size-4 mr-2" />
                        Extract Pages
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
