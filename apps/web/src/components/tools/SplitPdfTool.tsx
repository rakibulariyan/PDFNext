"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { PDFDocument } from "pdf-lib";
import {
  FileText,
  Download,
  Loader2,
  Check,
  AlertCircle,
  Scissors,
  Plus,
  Trash2,
  Layers,
  LayoutGrid,
  HardDrive,
  Info,
  Archive,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { Dropzone } from "./Dropzone";
import { cn, formatBytes } from "@/lib/utils";
import { createZipBlob } from "@/lib/zip";
import { ProcessingResultScreen } from "./ProcessingResultScreen";

type SplitTab = "range" | "pages" | "size";
type RangeSubMode = "custom" | "fixed";
type PagesSubMode = "all" | "select";

interface PageRangeItem {
  id: string;
  from: number;
  to: number;
}

interface SplitOutputFile {
  name: string;
  url: string;
  size: number;
  pageCount: number;
  buffer: ArrayBuffer;
}

function parsePageSelection(input: string, maxPages: number): number[] {
  const indices = new Set<number>();
  const parts = input
    .split(",")
    .map((p) => p.trim())
    .filter(Boolean);

  for (const part of parts) {
    if (part.includes("-")) {
      const [sStr, eStr] = part.split("-").map((s) => s.trim());
      const start = parseInt(sStr, 10);
      const end = parseInt(eStr, 10);
      if (isNaN(start) || isNaN(end) || start < 1 || end > maxPages || start > end) {
        throw new Error(`Invalid range "${part}". Pages must be between 1 and ${maxPages}.`);
      }
      for (let i = start; i <= end; i++) indices.add(i);
    } else {
      const page = parseInt(part, 10);
      if (isNaN(page) || page < 1 || page > maxPages) {
        throw new Error(`Invalid page "${part}". Must be between 1 and ${maxPages}.`);
      }
      indices.add(page);
    }
  }
  return Array.from(indices).sort((a, b) => a - b);
}

function formatPagesCompact(pages: number[]): string {
  if (pages.length === 0) return "";
  const sorted = Array.from(new Set(pages)).sort((a, b) => a - b);
  const ranges: string[] = [];
  let start = sorted[0];
  let prev = sorted[0];

  for (let i = 1; i < sorted.length; i++) {
    if (sorted[i] === prev + 1) {
      prev = sorted[i];
    } else {
      ranges.push(start === prev ? `${start}` : `${start}-${prev}`);
      start = sorted[i];
      prev = sorted[i];
    }
  }
  ranges.push(start === prev ? `${start}` : `${start}-${prev}`);
  return ranges.join(", ");
}

export function SplitPdfTool() {
  const [file, setFile] = useState<File | null>(null);
  const [totalPages, setTotalPages] = useState<number>(0);
  const [thumbnails, setThumbnails] = useState<Record<number, string>>({});

  // Split mode states
  const [activeTab, setActiveTab] = useState<SplitTab>("range");
  const [rangeMode, setRangeMode] = useState<RangeSubMode>("custom");
  const [customRanges, setCustomRanges] = useState<PageRangeItem[]>([]);
  const [fixedStep, setFixedStep] = useState<number>(1);
  const [mergeRanges, setMergeRanges] = useState<boolean>(false);

  const [pagesMode, setPagesMode] = useState<PagesSubMode>("all");
  const [selectedPagesText, setSelectedPagesText] = useState<string>("");
  const [selectedPagesSet, setSelectedPagesSet] = useState<Set<number>>(new Set());
  const [mergeExtractedPages, setMergeExtractedPages] = useState<boolean>(false);

  const [maxSizeMB, setMaxSizeMB] = useState<number>(5);

  // Processing & results
  const [isProcessing, setIsProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [statusMessage, setStatusMessage] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [outputFiles, setOutputFiles] = useState<SplitOutputFile[]>([]);
  const [zipDownloadUrl, setZipDownloadUrl] = useState<string | null>(null);
  const [zipFileName, setZipFileName] = useState<string>("");
  const [zipSizeBytes, setZipSizeBytes] = useState<number | undefined>(undefined);
  const [singleDownloadName, setSingleDownloadName] = useState<string>("");

  const renderSessionRef = useRef<number>(0);

  const revokeOutputs = (filesToRevoke: SplitOutputFile[], zipUrl: string | null) => {
    for (const f of filesToRevoke) URL.revokeObjectURL(f.url);
    if (zipUrl) URL.revokeObjectURL(zipUrl);
  };

  useEffect(() => {
    return () => {
      revokeOutputs(outputFiles, zipDownloadUrl);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const renderThumbnailsProgressively = async (selectedFile: File, pageCount: number, sessionId: number) => {
    try {
      const pdfjsLib = await import("pdfjs-dist");
      if (!pdfjsLib.GlobalWorkerOptions.workerSrc) {
        pdfjsLib.GlobalWorkerOptions.workerSrc = `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/${pdfjsLib.version}/pdf.worker.min.js`;
      }
      const buffer = await selectedFile.arrayBuffer();
      const doc = await pdfjsLib.getDocument({ data: new Uint8Array(buffer.slice(0)) }).promise;

      const maxPreviewPages = Math.min(pageCount, 60);
      for (let p = 1; p <= maxPreviewPages; p++) {
        if (renderSessionRef.current !== sessionId) return;
        const page = await doc.getPage(p);
        const viewport = page.getViewport({ scale: 0.35 });
        const canvas = document.createElement("canvas");
        const ctx = canvas.getContext("2d", { alpha: false });
        if (!ctx) continue;
        canvas.width = Math.max(1, Math.floor(viewport.width));
        canvas.height = Math.max(1, Math.floor(viewport.height));
        ctx.fillStyle = "#FFFFFF";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        await page.render({ canvasContext: ctx, viewport }).promise;
        const dataUrl = canvas.toDataURL("image/jpeg", 0.8);
        if (renderSessionRef.current !== sessionId) return;
        setThumbnails((prev) => ({ ...prev, [p]: dataUrl }));
      }
    } catch {
      // Thumbnails are progressive enhancement; splitting still works without them.
    }
  };

  const handleFileSelected = async (files: File[]) => {
    if (files.length === 0) return;
    const selected = files[0];
    setErrorMessage(null);
    revokeOutputs(outputFiles, zipDownloadUrl);
    setOutputFiles([]);
    setZipDownloadUrl(null);
    setThumbnails({});

    try {
      const buffer = await selected.arrayBuffer();
      const doc = await PDFDocument.load(buffer, { ignoreEncryption: true });
      const pages = doc.getPageCount();
      if (pages === 0) {
        throw new Error("The selected PDF contains 0 pages.");
      }

      setFile(selected);
      setTotalPages(pages);
      setCustomRanges([{ id: `r-${Date.now()}`, from: 1, to: pages }]);
      setFixedStep(1);
      setSelectedPagesSet(new Set());
      setSelectedPagesText("");
      setActiveTab("range");
      setRangeMode("custom");
      setPagesMode("all");

      const sid = ++renderSessionRef.current;
      void renderThumbnailsProgressively(selected, pages, sid);
    } catch {
      setErrorMessage(
        `Failed to parse "${selected.name}". The document might be corrupted or encrypted with a password.`
      );
    }
  };

  const computedFixedRanges = useMemo<PageRangeItem[]>(() => {
    if (totalPages <= 0) return [];
    const step = Math.max(1, Math.min(totalPages, fixedStep || 1));
    const list: PageRangeItem[] = [];
    for (let start = 1; start <= totalPages; start += step) {
      const end = Math.min(totalPages, start + step - 1);
      list.push({ id: `fixed-${start}-${end}`, from: start, to: end });
    }
    return list;
  }, [totalPages, fixedStep]);

  const activeRanges = rangeMode === "custom" ? customRanges : computedFixedRanges;

  const estimatedOutputCount = useMemo(() => {
    if (totalPages === 0) return 0;
    if (activeTab === "range") {
      if (activeRanges.length === 0) return 0;
      return mergeRanges ? 1 : activeRanges.length;
    }
    if (activeTab === "pages") {
      if (pagesMode === "all") return totalPages;
      const count = selectedPagesSet.size;
      if (count === 0) return 0;
      return mergeExtractedPages ? 1 : count;
    }
    // Size mode estimate
    const targetBytes = Math.max(0.2, maxSizeMB) * 1024 * 1024;
    return file ? Math.max(1, Math.ceil(file.size / targetBytes)) : 1;
  }, [
    totalPages,
    activeTab,
    activeRanges.length,
    mergeRanges,
    pagesMode,
    selectedPagesSet.size,
    mergeExtractedPages,
    maxSizeMB,
    file,
  ]);

  const addCustomRange = () => {
    const lastTo = customRanges.length > 0 ? customRanges[customRanges.length - 1].to : 0;
    const nextFrom = Math.min(totalPages, lastTo + 1);
    setCustomRanges((prev) => [
      ...prev,
      { id: `r-${Date.now()}-${Math.random()}`, from: nextFrom, to: totalPages },
    ]);
  };

  const updateCustomRange = (id: string, field: "from" | "to", rawVal: string) => {
    const num = Math.max(1, Math.min(totalPages, parseInt(rawVal || "1", 10) || 1));
    setCustomRanges((prev) =>
      prev.map((r) => (r.id === id ? { ...r, [field]: num } : r))
    );
  };

  const removeCustomRange = (id: string) => {
    setCustomRanges((prev) => (prev.length > 1 ? prev.filter((r) => r.id !== id) : prev));
  };

  const togglePageSelection = (pageNum: number) => {
    if (pagesMode === "all") {
      setPagesMode("select");
    }
    setSelectedPagesSet((prev) => {
      const next = new Set(prev);
      if (next.has(pageNum)) {
        next.delete(pageNum);
      } else {
        next.add(pageNum);
      }
      setSelectedPagesText(formatPagesCompact(Array.from(next)));
      return next;
    });
  };

  const handleSelectedPagesTextChange = (val: string) => {
    setSelectedPagesText(val);
    if (!val.trim()) {
      setSelectedPagesSet(new Set());
      return;
    }
    try {
      const parsed = parsePageSelection(val, totalPages);
      setSelectedPagesSet(new Set(parsed));
    } catch {
      // Allow incomplete typing like "1-" without clearing set
    }
  };

  const handleSplit = async () => {
    if (!file || totalPages === 0) return;

    setIsProcessing(true);
    setProgress(10);
    setStatusMessage("Preparing PDF pages...");
    setErrorMessage(null);
    revokeOutputs(outputFiles, zipDownloadUrl);
    setOutputFiles([]);
    setZipDownloadUrl(null);

    try {
      const buffer = await file.arrayBuffer();
      const srcDoc = await PDFDocument.load(buffer);
      const baseName = file.name.replace(/\.pdf$/i, "") || "document";

      const pageGroups: { label: string; indices: number[] }[] = [];

      if (activeTab === "range") {
        if (activeRanges.length === 0) {
          throw new Error("Add at least one valid page range.");
        }
        for (let i = 0; i < activeRanges.length; i++) {
          const r = activeRanges[i];
          if (r.from < 1 || r.to > totalPages || r.from > r.to) {
            throw new Error(`Invalid Range ${i + 1} (${r.from}-${r.to}). Pages must be 1 to ${totalPages}.`);
          }
          const indices: number[] = [];
          for (let p = r.from; p <= r.to; p++) indices.push(p - 1);
          pageGroups.push({ label: `${baseName}_pages_${r.from}-${r.to}.pdf`, indices });
        }

        if (mergeRanges && pageGroups.length > 1) {
          const mergedIndices = pageGroups.flatMap((g) => g.indices);
          pageGroups.splice(0, pageGroups.length, {
            label: `${baseName}_merged_ranges.pdf`,
            indices: mergedIndices,
          });
        }
      } else if (activeTab === "pages") {
        let targetPages: number[] = [];
        if (pagesMode === "all") {
          targetPages = Array.from({ length: totalPages }, (_, i) => i + 1);
        } else {
          if (selectedPagesText.trim()) {
            targetPages = parsePageSelection(selectedPagesText, totalPages);
          } else {
            targetPages = Array.from(selectedPagesSet).sort((a, b) => a - b);
          }
          if (targetPages.length === 0) {
            throw new Error("Please select at least one page to extract.");
          }
        }

        if (mergeExtractedPages) {
          pageGroups.push({
            label: `${baseName}_extracted.pdf`,
            indices: targetPages.map((p) => p - 1),
          });
        } else {
          for (const p of targetPages) {
            pageGroups.push({
              label: `${baseName}_page_${p}.pdf`,
              indices: [p - 1],
            });
          }
        }
      } else {
        // Size mode: pack pages sequentially while keeping each output <= targetBytes
        const targetBytes = Math.max(0.2, Number(maxSizeMB) || 5) * 1024 * 1024;
        let currentDoc = await PDFDocument.create();
        let currentIndices: number[] = [];
        let partNum = 1;

        for (let idx = 0; idx < totalPages; idx++) {
          setProgress(15 + Math.round((idx / totalPages) * 65));
          setStatusMessage(`Packing page ${idx + 1} of ${totalPages}...`);

          const [copied] = await currentDoc.copyPages(srcDoc, [idx]);
          currentDoc.addPage(copied);
          const bytes = await currentDoc.save();

          if (bytes.byteLength > targetBytes && currentIndices.length > 0) {
            pageGroups.push({
              label: `${baseName}_part_${partNum}.pdf`,
              indices: [...currentIndices],
            });
            partNum += 1;
            currentDoc = await PDFDocument.create();
            const [freshCopy] = await currentDoc.copyPages(srcDoc, [idx]);
            currentDoc.addPage(freshCopy);
            currentIndices = [idx];
          } else {
            currentIndices.push(idx);
          }
        }
        if (currentIndices.length > 0) {
          pageGroups.push({
            label: `${baseName}_part_${partNum}.pdf`,
            indices: currentIndices,
          });
        }
      }

      const generated: SplitOutputFile[] = [];
      for (let i = 0; i < pageGroups.length; i++) {
        const grp = pageGroups[i];
        setStatusMessage(`Building PDF ${i + 1} of ${pageGroups.length}...`);
        setProgress(25 + Math.round(((i + 1) / pageGroups.length) * 65));

        const outDoc = await PDFDocument.create();
        const copied = await outDoc.copyPages(srcDoc, grp.indices);
        copied.forEach((p) => outDoc.addPage(p));
        const pdfBytes = await outDoc.save();
        const rawBuf = pdfBytes.buffer.slice(pdfBytes.byteOffset, pdfBytes.byteOffset + pdfBytes.byteLength) as ArrayBuffer;
        const blob = new Blob([rawBuf], { type: "application/pdf" });
        generated.push({
          name: grp.label,
          url: URL.createObjectURL(blob),
          size: blob.size,
          pageCount: grp.indices.length,
          buffer: rawBuf,
        });
      }

      setOutputFiles(generated);
      if (generated.length === 1) {
        setSingleDownloadName(generated[0].name);
      } else {
        setStatusMessage("Packaging ZIP archive...");
        const zipBlob = createZipBlob(
          generated.map((g) => ({ name: g.name, data: new Uint8Array(g.buffer) }))
        );
        setZipDownloadUrl(URL.createObjectURL(zipBlob));
        setZipFileName(`${baseName}_split_files.zip`);
        setZipSizeBytes(zipBlob.size);
      }

      setProgress(100);
      setStatusMessage("Split completed!");
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : "Failed to split PDF.");
    } finally {
      setIsProcessing(false);
    }
  };

  const resetAll = () => {
    renderSessionRef.current += 1;
    revokeOutputs(outputFiles, zipDownloadUrl);
    setFile(null);
    setTotalPages(0);
    setThumbnails({});
    setCustomRanges([]);
    setSelectedPagesSet(new Set());
    setSelectedPagesText("");
    setOutputFiles([]);
    setZipDownloadUrl(null);
    setErrorMessage(null);
    setProgress(0);
  };

  // Result screen
  if (file && outputFiles.length === 1) {
    const single = outputFiles[0];
    return (
      <ProcessingResultScreen
        title="Split PDF is Ready"
        statusDescription={`Extracted ${single.pageCount} ${single.pageCount === 1 ? "page" : "pages"} from "${file.name}".`}
        downloadUrl={single.url}
        downloadFileName={singleDownloadName || single.name}
        originalFileName={file.name}
        pdfBuffer={single.buffer}
        fileSize={single.size}
        pageCount={single.pageCount}
        toolSlug="split-pdf"
        onUpdateDownloadFileName={setSingleDownloadName}
        onStartOver={resetAll}
        onContinueEditing={() => {
          revokeOutputs(outputFiles, zipDownloadUrl);
          setOutputFiles([]);
          setZipDownloadUrl(null);
        }}
      />
    );
  }

  if (file && outputFiles.length > 1 && zipDownloadUrl) {
    return (
      <ProcessingResultScreen
        title={`Split into ${outputFiles.length} PDFs`}
        statusDescription={`Created ${outputFiles.length} separate PDF files from "${file.name}" locally in your browser.`}
        downloadUrl={zipDownloadUrl}
        downloadFileName={zipFileName}
        downloadButtonLabel={`Download All as ZIP (${outputFiles.length})`}
        fileSize={zipSizeBytes}
        toolSlug="split-pdf"
        onStartOver={resetAll}
        onContinueEditing={() => {
          revokeOutputs(outputFiles, zipDownloadUrl);
          setOutputFiles([]);
          setZipDownloadUrl(null);
        }}
        customPreviewSlot={
          <Card className="border shadow-sm">
            <CardHeader className="pb-3 border-b flex flex-row items-center justify-between">
              <CardTitle className="text-sm font-semibold flex items-center gap-2">
                <Archive className="size-4 text-primary" />
                <span>Split Output Files ({outputFiles.length})</span>
              </CardTitle>
              <Button size="sm" variant="outline" className="h-8 text-xs gap-1.5" asChild>
                <a href={zipDownloadUrl} download={zipFileName}>
                  <Download className="size-3.5" />
                  <span>Download ZIP</span>
                </a>
              </Button>
            </CardHeader>
            <CardContent className="p-4 divide-y max-h-96 overflow-y-auto">
              {outputFiles.map((out, idx) => (
                <div key={`${out.name}-${idx}`} className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-8 h-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0">
                      <FileText className="size-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-medium truncate">{out.name}</p>
                      <p className="text-xs text-muted-foreground">
                        {out.pageCount} {out.pageCount === 1 ? "page" : "pages"} • {formatBytes(out.size)}
                      </p>
                    </div>
                  </div>
                  <Button size="sm" variant="outline" className="h-8 text-xs gap-1.5 shrink-0" asChild>
                    <a href={out.url} download={out.name}>
                      <Download className="size-3.5" />
                      <span>Download</span>
                    </a>
                  </Button>
                </div>
              ))}
            </CardContent>
          </Card>
        }
      />
    );
  }

  if (!file) {
    return (
      <div className="w-full max-w-4xl mx-auto flex flex-col gap-4">
        <Dropzone
          accept="application/pdf"
          multiple={false}
          maxFiles={1}
          maxSizeMB={50}
          onFilesSelected={handleFileSelected}
        />
        {errorMessage && (
          <div className="flex items-center gap-2 p-3 text-xs text-destructive bg-destructive/10 rounded-xl border border-destructive/20">
            <AlertCircle className="size-4 shrink-0" />
            <span>{errorMessage}</span>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="w-full max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left: Visual Preview Workspace */}
      <div className="lg:col-span-8 flex flex-col gap-4">
        <Card className="border shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between gap-3 pb-3 border-b">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0">
                <FileText className="size-4" />
              </div>
              <div className="min-w-0">
                <CardTitle className="text-sm font-semibold truncate">{file.name}</CardTitle>
                <p className="text-xs text-muted-foreground">
                  {formatBytes(file.size)} • {totalPages} {totalPages === 1 ? "page" : "pages"} • Processed locally
                </p>
              </div>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={resetAll}
              disabled={isProcessing}
              className="text-xs text-muted-foreground hover:text-foreground shrink-0"
            >
              Change File
            </Button>
          </CardHeader>

          <CardContent className="p-5 bg-muted/20 min-h-[420px]">
            {/* Range Tab Preview: dashed Range cards */}
            {activeTab === "range" && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {activeRanges.map((rng, idx) => {
                  const isSinglePage = rng.from === rng.to;
                  const firstThumb = thumbnails[rng.from];
                  const lastThumb = thumbnails[rng.to];
                  return (
                    <div key={rng.id} className="flex flex-col items-center gap-2">
                      <span className="text-xs font-medium text-muted-foreground">
                        Range {idx + 1}
                      </span>
                      <div className="w-full rounded-xl border border-dashed border-border bg-background/70 p-4 flex items-center justify-center gap-3">
                        <div className="w-28 flex flex-col items-center gap-1.5 rounded-lg border bg-card p-2 shadow-xs">
                          <div className="w-full aspect-[3/4] bg-muted/40 rounded overflow-hidden flex items-center justify-center">
                            {firstThumb ? (
                              <img src={firstThumb} alt={`Page ${rng.from}`} className="w-full h-full object-contain" />
                            ) : (
                              <Loader2 className="size-4 animate-spin text-muted-foreground" />
                            )}
                          </div>
                          <span className="text-[11px] font-mono text-muted-foreground">{rng.from}</span>
                        </div>

                        {!isSinglePage && (
                          <>
                            <span className="text-lg font-bold text-muted-foreground tracking-widest">
                              •••
                            </span>
                            <div className="w-28 flex flex-col items-center gap-1.5 rounded-lg border bg-card p-2 shadow-xs">
                              <div className="w-full aspect-[3/4] bg-muted/40 rounded overflow-hidden flex items-center justify-center">
                                {lastThumb ? (
                                  <img src={lastThumb} alt={`Page ${rng.to}`} className="w-full h-full object-contain" />
                                ) : (
                                  <Loader2 className="size-4 animate-spin text-muted-foreground" />
                                )}
                              </div>
                              <span className="text-[11px] font-mono text-muted-foreground">{rng.to}</span>
                            </div>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Pages Tab Preview: clickable page thumbnail grid */}
            {activeTab === "pages" && (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3.5">
                {Array.from({ length: totalPages }, (_, i) => i + 1).map((pageNum) => {
                  const isSelected = pagesMode === "all" || selectedPagesSet.has(pageNum);
                  const thumb = thumbnails[pageNum];
                  return (
                    <button
                      key={pageNum}
                      type="button"
                      onClick={() => togglePageSelection(pageNum)}
                      className={cn(
                        "relative group flex flex-col items-center gap-2 rounded-xl border bg-card p-2.5 transition-all text-left",
                        isSelected
                          ? "border-primary ring-2 ring-primary/20 shadow-sm"
                          : "border-border hover:border-primary/50 opacity-75 hover:opacity-100"
                      )}
                    >
                      <span
                        className={cn(
                          "absolute top-2 left-2 z-10 size-5 rounded-full flex items-center justify-center transition-colors",
                          isSelected
                            ? "bg-primary text-primary-foreground"
                            : "bg-background/90 border border-border text-transparent group-hover:border-primary/50"
                        )}
                      >
                        <Check className="size-3" />
                      </span>
                      <div className="w-full aspect-[3/4] bg-muted/30 rounded-md overflow-hidden flex items-center justify-center">
                        {thumb ? (
                          <img src={thumb} alt={`Page ${pageNum}`} className="w-full h-full object-contain" />
                        ) : (
                          <span className="text-xs font-mono text-muted-foreground">P.{pageNum}</span>
                        )}
                      </div>
                      <span className="text-xs font-mono font-medium text-foreground">
                        {pageNum}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            {/* Size Tab Preview */}
            {activeTab === "size" && (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3.5">
                {Array.from({ length: Math.min(totalPages, 12) }, (_, i) => i + 1).map((pageNum) => {
                  const thumb = thumbnails[pageNum];
                  return (
                    <div
                      key={pageNum}
                      className="flex flex-col items-center gap-2 rounded-xl border bg-card p-2.5"
                    >
                      <div className="w-full aspect-[3/4] bg-muted/30 rounded-md overflow-hidden flex items-center justify-center">
                        {thumb ? (
                          <img src={thumb} alt={`Page ${pageNum}`} className="w-full h-full object-contain" />
                        ) : (
                          <span className="text-xs font-mono text-muted-foreground">P.{pageNum}</span>
                        )}
                      </div>
                      <span className="text-xs font-mono text-muted-foreground">{pageNum}</span>
                    </div>
                  );
                })}
                {totalPages > 12 && (
                  <div className="flex items-center justify-center rounded-xl border border-dashed bg-background/50 p-4 text-xs text-muted-foreground">
                    +{totalPages - 12} more pages
                  </div>
                )}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Right: Split Settings Panel */}
      <div className="lg:col-span-4 flex flex-col gap-4">
        <Card className="border shadow-sm overflow-hidden">
          <CardHeader className="pb-3 border-b text-center">
            <CardTitle className="text-base font-bold">Split</CardTitle>
          </CardHeader>

          {/* 3-Tab Top Bar (Range | Pages | Size) */}
          <div className="grid grid-cols-3 border-b bg-muted/20">
            {(
              [
                { id: "range", label: "Range", icon: Layers },
                { id: "pages", label: "Pages", icon: LayoutGrid },
                { id: "size", label: "Size", icon: HardDrive },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  disabled={isProcessing}
                  onClick={() => setActiveTab(tab.id)}
                  className={cn(
                    "relative py-3 px-2 flex flex-col items-center gap-1.5 text-xs font-medium transition-colors border-r last:border-r-0",
                    isActive
                      ? "bg-card text-primary font-semibold"
                      : "text-muted-foreground hover:text-foreground hover:bg-muted/40"
                  )}
                >
                  {isActive && (
                    <span className="absolute top-1.5 left-2 size-4 rounded-full bg-emerald-500 text-white flex items-center justify-center">
                      <Check className="size-2.5" />
                    </span>
                  )}
                  <Icon className="size-4" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          <CardContent className="p-4 flex flex-col gap-4">
            {/* RANGE TAB CONTROLS */}
            {activeTab === "range" && (
              <>
                <div className="flex flex-col gap-2">
                  <Label className="text-xs font-semibold text-foreground">Range mode:</Label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={isProcessing}
                      onClick={() => setRangeMode("custom")}
                      className={cn(
                        "py-2 px-3 rounded-lg border text-xs font-medium transition-all",
                        rangeMode === "custom"
                          ? "border-primary bg-primary/5 text-primary ring-1 ring-primary/30"
                          : "border-border bg-muted/30 text-muted-foreground hover:text-foreground"
                      )}
                    >
                      Custom ranges
                    </button>
                    <button
                      type="button"
                      disabled={isProcessing}
                      onClick={() => setRangeMode("fixed")}
                      className={cn(
                        "py-2 px-3 rounded-lg border text-xs font-medium transition-all",
                        rangeMode === "fixed"
                          ? "border-primary bg-primary/5 text-primary ring-1 ring-primary/30"
                          : "border-border bg-muted/30 text-muted-foreground hover:text-foreground"
                      )}
                    >
                      Fixed ranges
                    </button>
                  </div>
                </div>

                {rangeMode === "custom" ? (
                  <div className="flex flex-col gap-3">
                    {customRanges.map((rng, idx) => (
                      <div key={rng.id} className="flex flex-col gap-1.5">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                            Range <Badge variant="outline" className="text-[10px] font-mono px-1.5">{idx + 1}</Badge>
                          </span>
                          {customRanges.length > 1 && (
                            <button
                              type="button"
                              onClick={() => removeCustomRange(rng.id)}
                              className="text-muted-foreground hover:text-destructive"
                              aria-label={`Remove range ${idx + 1}`}
                            >
                              <Trash2 className="size-3.5" />
                            </button>
                          )}
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <div className="flex items-center rounded-lg border overflow-hidden">
                            <span className="px-2 py-1.5 text-[11px] bg-muted/40 border-r text-muted-foreground shrink-0">
                              from
                            </span>
                            <Input
                              type="number"
                              min={1}
                              max={totalPages}
                              value={rng.from}
                              onChange={(e) => updateCustomRange(rng.id, "from", e.target.value)}
                              className="border-0 h-8 text-xs font-mono focus-visible:ring-0"
                            />
                          </div>
                          <div className="flex items-center rounded-lg border overflow-hidden">
                            <span className="px-2 py-1.5 text-[11px] bg-muted/40 border-r text-muted-foreground shrink-0">
                              to
                            </span>
                            <Input
                              type="number"
                              min={1}
                              max={totalPages}
                              value={rng.to}
                              onChange={(e) => updateCustomRange(rng.id, "to", e.target.value)}
                              className="border-0 h-8 text-xs font-mono focus-visible:ring-0"
                            />
                          </div>
                        </div>
                      </div>
                    ))}

                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={isProcessing}
                      onClick={addCustomRange}
                      className="w-fit mx-auto h-8 text-xs gap-1.5 border-primary/40 text-primary hover:bg-primary/5"
                    >
                      <Plus className="size-3.5" />
                      <span>Add Range</span>
                    </Button>

                    <label className="flex items-center gap-2 text-xs text-foreground cursor-pointer select-none pt-1">
                      <input
                        type="checkbox"
                        checked={mergeRanges}
                        onChange={(e) => setMergeRanges(e.target.checked)}
                        className="rounded border-border text-primary focus:ring-primary"
                      />
                      <span>Merge all ranges in one PDF file.</span>
                    </label>
                  </div>
                ) : (
                  <div className="flex flex-col gap-3">
                    <div className="flex items-center justify-between gap-3">
                      <Label htmlFor="fixed-step" className="text-xs text-foreground">
                        Split into page ranges of:
                      </Label>
                      <Input
                        id="fixed-step"
                        type="number"
                        min={1}
                        max={totalPages}
                        value={fixedStep}
                        onChange={(e) =>
                          setFixedStep(Math.max(1, Math.min(totalPages, parseInt(e.target.value || "1", 10) || 1)))
                        }
                        className="w-20 h-8 text-xs font-mono text-right"
                      />
                    </div>
                  </div>
                )}
              </>
            )}

            {/* PAGES TAB CONTROLS */}
            {activeTab === "pages" && (
              <>
                <div className="flex flex-col gap-2">
                  <Label className="text-xs font-semibold text-foreground">Extract mode:</Label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={isProcessing}
                      onClick={() => setPagesMode("all")}
                      className={cn(
                        "py-2 px-3 rounded-lg border text-xs font-medium transition-all",
                        pagesMode === "all"
                          ? "border-primary bg-primary/5 text-primary ring-1 ring-primary/30"
                          : "border-border bg-muted/30 text-muted-foreground hover:text-foreground"
                      )}
                    >
                      Extract all pages
                    </button>
                    <button
                      type="button"
                      disabled={isProcessing}
                      onClick={() => setPagesMode("select")}
                      className={cn(
                        "py-2 px-3 rounded-lg border text-xs font-medium transition-all",
                        pagesMode === "select"
                          ? "border-primary bg-primary/5 text-primary ring-1 ring-primary/30"
                          : "border-border bg-muted/30 text-muted-foreground hover:text-foreground"
                      )}
                    >
                      Select pages
                    </button>
                  </div>
                </div>

                {pagesMode === "select" && (
                  <div className="flex flex-col gap-3">
                    <div className="flex flex-col gap-1.5">
                      <Label htmlFor="pages-extract" className="text-xs font-semibold">
                        Pages to extract:
                      </Label>
                      <Input
                        id="pages-extract"
                        placeholder={`example: 1,5-8 (Max: ${totalPages})`}
                        value={selectedPagesText}
                        onChange={(e) => handleSelectedPagesTextChange(e.target.value)}
                        className="h-9 text-xs font-mono"
                      />
                    </div>

                    <label className="flex items-center gap-2 text-xs text-foreground cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={mergeExtractedPages}
                        onChange={(e) => setMergeExtractedPages(e.target.checked)}
                        className="rounded border-border text-primary focus:ring-primary"
                      />
                      <span>Merge extracted pages into one PDF file.</span>
                    </label>
                  </div>
                )}
              </>
            )}

            {/* SIZE TAB CONTROLS */}
            {activeTab === "size" && (
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between gap-3">
                  <Label htmlFor="max-size-mb" className="text-xs font-semibold text-foreground">
                    Max size per PDF (MB):
                  </Label>
                  <Input
                    id="max-size-mb"
                    type="number"
                    min={0.5}
                    step={0.5}
                    max={50}
                    value={maxSizeMB}
                    onChange={(e) => setMaxSizeMB(Math.max(0.5, parseFloat(e.target.value || "5") || 5))}
                    className="w-24 h-8 text-xs font-mono text-right"
                  />
                </div>
                <p className="text-[11px] text-muted-foreground">
                  Pages are grouped sequentially so each split PDF stays under the target size.
                </p>
              </div>
            )}

            {/* Info Summary Box */}
            <div className="flex items-start gap-2.5 p-3 rounded-lg bg-primary/5 border border-primary/20 text-xs text-foreground">
              <Info className="size-4 text-primary shrink-0 mt-0.5" />
              <span>
                {activeTab === "range" && rangeMode === "fixed" ? (
                  <>
                    This PDF will be split into files of <strong>{fixedStep}</strong>{" "}
                    {fixedStep === 1 ? "page" : "pages"}. <strong>{estimatedOutputCount}</strong>{" "}
                    {estimatedOutputCount === 1 ? "PDF" : "PDFs"} will be created.
                  </>
                ) : activeTab === "pages" ? (
                  <>
                    Selected pages will be converted into{" "}
                    {mergeExtractedPages && pagesMode === "select" ? "one merged PDF file." : "separate PDF files."}{" "}
                    <strong>{estimatedOutputCount}</strong>{" "}
                    {estimatedOutputCount === 1 ? "PDF" : "PDFs"} will be created.
                  </>
                ) : activeTab === "size" ? (
                  <>
                    Estimated output: ~<strong>{estimatedOutputCount}</strong>{" "}
                    {estimatedOutputCount === 1 ? "PDF" : "PDFs"} (each ≤ {maxSizeMB} MB).
                  </>
                ) : (
                  <>
                    <strong>{estimatedOutputCount}</strong>{" "}
                    {estimatedOutputCount === 1 ? "PDF file" : "PDF files"} will be created.
                  </>
                )}
              </span>
            </div>

            {isProcessing && (
              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-muted-foreground">{statusMessage}</span>
                  <span className="font-mono font-semibold">{progress}%</span>
                </div>
                <Progress value={progress} className="h-1.5" />
              </div>
            )}

            {errorMessage && (
              <div className="flex items-center gap-2 p-2.5 text-xs text-destructive bg-destructive/10 rounded-lg border border-destructive/20">
                <AlertCircle className="size-4 shrink-0" />
                <span>{errorMessage}</span>
              </div>
            )}

            <Button
              type="button"
              size="lg"
              disabled={isProcessing || estimatedOutputCount === 0}
              onClick={handleSplit}
              className="w-full h-11 text-sm font-semibold gap-2"
            >
              {isProcessing ? (
                <>
                  <Loader2 className="size-4 animate-spin" />
                  <span>Splitting PDF...</span>
                </>
              ) : (
                <>
                  <Scissors className="size-4" />
                  <span>Split PDF</span>
                </>
              )}
            </Button>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
