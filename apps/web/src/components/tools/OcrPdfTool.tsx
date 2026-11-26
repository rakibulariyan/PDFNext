"use client";

import React, { useState } from "react";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import {
  FileText,
  ScanText,
  Loader2,
  AlertCircle,
  Languages,
  ShieldCheck,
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

const OCR_LANGUAGES = [
  { code: "eng", label: "English (eng)" },
  { code: "spa", label: "Spanish (spa)" },
  { code: "fra", label: "French (fra)" },
  { code: "deu", label: "German (deu)" },
  { code: "ita", label: "Italian (ita)" },
  { code: "por", label: "Portuguese (por)" },
  { code: "hin", label: "Hindi (hin)" },
  { code: "ben", label: "Bengali (ben)" },
  { code: "ara", label: "Arabic (ara)" },
  { code: "chi_sim", label: "Chinese Simplified (chi_sim)" },
  { code: "jpn", label: "Japanese (jpn)" },
] as const;

function parsePageRange(input: string, maxPages: number): number[] {
  const pages = new Set<number>();
  const parts = input.split(",").map((s) => s.trim()).filter(Boolean);
  for (const part of parts) {
    if (part.includes("-")) {
      const [startStr, endStr] = part.split("-").map((s) => s.trim());
      const start = Math.max(1, parseInt(startStr, 10));
      const end = Math.min(maxPages, parseInt(endStr, 10));
      if (!Number.isNaN(start) && !Number.isNaN(end) && start <= end) {
        for (let p = start; p <= end; p++) pages.add(p);
      }
    } else {
      const num = parseInt(part, 10);
      if (!Number.isNaN(num) && num >= 1 && num <= maxPages) {
        pages.add(num);
      }
    }
  }
  return Array.from(pages).sort((a, b) => a - b);
}

function sanitizePdfWinAnsi(text: string): string {
  // Standard Helvetica uses WinAnsi; strip unsupported characters safely so drawText never throws
  return text.replace(/[^\x20-\x7E\xA0-\xFF]/g, " ");
}

export function OcrPdfTool() {
  const [file, setFile] = useState<File | null>(null);
  const [totalPages, setTotalPages] = useState<number>(0);
  const [language, setLanguage] = useState<string>("eng");
  const [pageMode, setPageMode] = useState<"all" | "range">("all");
  const [pageRangeInput, setPageRangeInput] = useState<string>("1-3");

  const [isProcessing, setIsProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [statusMessage, setStatusMessage] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [downloadUrl, setDownloadUrl] = useState<string | null>(null);
  const [downloadFileName, setDownloadFileName] = useState("");
  const [convertedBuffer, setConvertedBuffer] = useState<ArrayBuffer | null>(null);
  const [convertedSizeBytes, setConvertedSizeBytes] = useState<number | undefined>(undefined);
  const [recognizedWordsCount, setRecognizedWordsCount] = useState<number>(0);

  const handleFileSelected = async (files: File[]) => {
    if (files.length === 0) return;
    const selected = files[0];
    setErrorMessage(null);
    setDownloadUrl(null);
    setFile(selected);

    try {
      const pdfjsLib = await import("pdfjs-dist");
      pdfjsLib.GlobalWorkerOptions.workerSrc = `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/${pdfjsLib.version}/pdf.worker.min.js`;
      const buf = await selected.arrayBuffer();
      const doc = await pdfjsLib.getDocument({ data: buf }).promise;
      setTotalPages(doc.numPages);
      setPageRangeInput(`1-${Math.min(doc.numPages, 5)}`);
    } catch {
      setTotalPages(0);
      setErrorMessage("Could not read PDF page count. Ensure the file is a valid unencrypted PDF.");
    }
  };

  const handleRunOcr = async () => {
    if (!file) return;
    setIsProcessing(true);
    setProgress(5);
    setStatusMessage("Initializing OCR engine and loading language data...");
    setErrorMessage(null);

    try {
      const pdfjsLib = await import("pdfjs-dist");
      pdfjsLib.GlobalWorkerOptions.workerSrc = `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/${pdfjsLib.version}/pdf.worker.min.js`;

      const { createWorker } = await import("tesseract.js");

      const originalBytes = await file.arrayBuffer();
      const pdfJsDoc = await pdfjsLib.getDocument({ data: originalBytes.slice(0) }).promise;
      const numPages = pdfJsDoc.numPages;

      const targetPages =
        pageMode === "all"
          ? Array.from({ length: numPages }, (_, i) => i + 1)
          : parsePageRange(pageRangeInput, numPages);

      if (targetPages.length === 0) {
        throw new Error("Please enter a valid page range (e.g. 1-3, 5).");
      }

      const pdfDoc = await PDFDocument.load(originalBytes, { ignoreEncryption: false });
      const helvetica = await pdfDoc.embedFont(StandardFonts.Helvetica);

      const worker = await createWorker(language, 1, {
        logger: (m: { status?: string; progress?: number }) => {
          if (m.status === "loading language traineddata") {
            setStatusMessage(`Downloading ${language} OCR language model...`);
          }
        },
      });

      let wordTotal = 0;

      try {
        for (let idx = 0; idx < targetPages.length; idx++) {
          const pageNum = targetPages[idx];
          setStatusMessage(`Recognizing text on page ${pageNum} (${idx + 1}/${targetPages.length})...`);

          const jsPage = await pdfJsDoc.getPage(pageNum);
          const scale = 2.0;
          const viewport = jsPage.getViewport({ scale });

          const canvas = document.createElement("canvas");
          const ctx = canvas.getContext("2d");
          canvas.width = viewport.width;
          canvas.height = viewport.height;

          if (ctx) {
            ctx.fillStyle = "#ffffff";
            ctx.fillRect(0, 0, canvas.width, canvas.height);
            await jsPage.render({ canvasContext: ctx, viewport }).promise;

            const result = await worker.recognize(canvas);
            const pdfLibPage = pdfDoc.getPage(pageNum - 1);
            const { width: pageW, height: pageH } = pdfLibPage.getSize();

            const scaleX = pageW / canvas.width;
            const scaleY = pageH / canvas.height;

            const words = (result.data as { words?: Array<{ text: string; bbox: { x0: number; y0: number; x1: number; y1: number } }> }).words || [];
            if (words.length > 0) {
              for (const w of words) {
                const clean = sanitizePdfWinAnsi(w.text).trim();
                if (!clean) continue;
                const boxH = Math.max((w.bbox.y1 - w.bbox.y0) * scaleY, 6);
                const x = w.bbox.x0 * scaleX;
                const y = pageH - w.bbox.y1 * scaleY;

                pdfLibPage.drawText(clean, {
                  x,
                  y,
                  size: Math.min(boxH * 0.85, 36),
                  font: helvetica,
                  color: rgb(0, 0, 0),
                  opacity: 0,
                });
                wordTotal += 1;
              }
            } else if (result.data.text && result.data.text.trim()) {
              // Line-level fallback if word boxes are unavailable
              const lines = result.data.text.split("\n").filter((l) => l.trim());
              lines.forEach((line, lineIdx) => {
                const clean = sanitizePdfWinAnsi(line).trim();
                if (!clean) return;
                pdfLibPage.drawText(clean, {
                  x: 36,
                  y: Math.max(24, pageH - 40 - lineIdx * 14),
                  size: 10,
                  font: helvetica,
                  color: rgb(0, 0, 0),
                  opacity: 0,
                });
                wordTotal += clean.split(/\s+/).length;
              });
            }
          }

          setProgress(Math.round(15 + ((idx + 1) / targetPages.length) * 80));
        }
      } finally {
        await worker.terminate();
      }

      setStatusMessage("Embedding invisible searchable text layer...");
      setProgress(96);

      const outBytes = await pdfDoc.save();
      const rawBuffer = outBytes.buffer as ArrayBuffer;
      const blob = new Blob([rawBuffer], { type: "application/pdf" });
      const url = URL.createObjectURL(blob);

      setRecognizedWordsCount(wordTotal);
      setConvertedBuffer(rawBuffer);
      setConvertedSizeBytes(blob.size);
      setDownloadUrl(url);
      setDownloadFileName(file.name.replace(/\.pdf$/i, "_ocr.pdf"));
      setProgress(100);
      setStatusMessage("Searchable PDF ready!");
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "OCR processing failed.";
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
    setConvertedBuffer(null);
    setConvertedSizeBytes(undefined);
    setRecognizedWordsCount(0);
    setErrorMessage(null);
    setProgress(0);
  };

  if (downloadUrl && file) {
    return (
      <ProcessingResultScreen
        title="OCR PDF Completed"
        statusDescription={`Recognized ${recognizedWordsCount.toLocaleString()} words and embedded an invisible searchable text layer while preserving original page appearance.`}
        downloadUrl={downloadUrl}
        downloadFileName={downloadFileName}
        originalFileName={file.name}
        pdfBuffer={convertedBuffer}
        fileSize={convertedSizeBytes}
        pageCount={totalPages || undefined}
        toolSlug="ocr-pdf"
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
                OCR PDF Workspace
              </CardTitle>
              <Badge variant="outline" className="text-xs">
                Local Browser OCR • Zero Upload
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
            <div className="flex items-center justify-between p-3.5 rounded-lg border bg-muted/20">
              <div className="flex items-center gap-3 min-w-0">
                <FileText className="size-5 text-primary shrink-0" />
                <div className="flex flex-col min-w-0">
                  <span className="truncate font-semibold text-foreground text-sm">
                    {file.name}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {formatBytes(file.size)}
                    {totalPages > 0 ? ` • ${totalPages} ${totalPages === 1 ? "page" : "pages"}` : ""}
                  </span>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-4 rounded-xl border border-border/70 bg-secondary/30">
              <div className="flex flex-col gap-2">
                <Label htmlFor="ocr-lang" className="text-xs font-semibold flex items-center gap-1.5">
                  <Languages className="size-3.5 text-primary" />
                  Document Language
                </Label>
                <select
                  id="ocr-lang"
                  value={language}
                  onChange={(e) => setLanguage(e.target.value)}
                  disabled={isProcessing}
                  className="flex h-9 rounded-md border border-input bg-background px-3 py-1 text-xs shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {OCR_LANGUAGES.map((lang) => (
                    <option key={lang.code} value={lang.code}>
                      {lang.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-col gap-2">
                <Label htmlFor="ocr-page-mode" className="text-xs font-semibold">
                  Pages to Process
                </Label>
                <div className="flex items-center gap-2">
                  <select
                    id="ocr-page-mode"
                    value={pageMode}
                    onChange={(e) => setPageMode(e.target.value as "all" | "range")}
                    disabled={isProcessing}
                    className="flex h-9 rounded-md border border-input bg-background px-3 py-1 text-xs shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <option value="all">All Pages{totalPages ? ` (${totalPages})` : ""}</option>
                    <option value="range">Page Range</option>
                  </select>
                  {pageMode === "range" && (
                    <Input
                      value={pageRangeInput}
                      onChange={(e) => setPageRangeInput(e.target.value)}
                      placeholder="e.g. 1-3, 5"
                      disabled={isProcessing}
                      className="h-9 text-xs"
                    />
                  )}
                </div>
              </div>
            </div>

            <p className="text-[11px] text-muted-foreground">
              Note: OCR embeds an invisible searchable text layer while preserving original visual appearance. Recognition accuracy depends on scan quality, resolution, fonts, and language.
            </p>

            {errorMessage && (
              <div className="flex items-center gap-2 p-3 text-xs text-destructive bg-destructive/10 rounded-md border border-destructive/20">
                <AlertCircle className="size-4 shrink-0" />
                <span>{errorMessage}</span>
              </div>
            )}

            {isProcessing && (
              <div className="flex flex-col gap-2">
                <div className="flex justify-between text-xs text-muted-foreground">
                  <span className="font-mono text-[11px]">{statusMessage}</span>
                  <span className="font-medium tabular-nums">{progress}%</span>
                </div>
                <Progress value={progress} />
              </div>
            )}

            <div className="pt-2 flex flex-col sm:flex-row items-center justify-between gap-3 border-t">
              <span className="text-xs text-muted-foreground flex items-center gap-1.5">
                <ShieldCheck className="size-3.5 text-emerald-600" />
                Runs locally in your browser; files are never uploaded.
              </span>

              <Button
                onClick={handleRunOcr}
                disabled={isProcessing}
                className="w-full sm:w-auto h-9 text-xs font-medium"
              >
                {isProcessing ? (
                  <>
                    <Loader2 className="size-3.5 mr-1.5 animate-spin" />
                    Running OCR...
                  </>
                ) : (
                  <>
                    <ScanText className="size-3.5 mr-1.5" />
                    Make Searchable PDF
                  </>
                )}
              </Button>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
