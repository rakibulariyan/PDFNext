"use client";

import React, { useRef, useState } from "react";
import {
  FileCode2,
  Globe,
  Upload,
  Download,
  Loader2,
  AlertCircle,
  Plus,
  Trash2,
  RefreshCw,
  Archive,
  Shield,
  Eye,
  RotateCcw,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { Dropzone } from "./Dropzone";
import { ProcessingResultScreen } from "./ProcessingResultScreen";
import { cn, formatBytes } from "@/lib/utils";

type InputTab = "files" | "markup" | "url";
type FileStage = "Waiting" | "Uploading" | "Rendering" | "Completed" | "Failed";

interface BatchHtmlItem {
  id: string;
  file: File;
  outputName: string;
  stage: FileStage;
  progress: number;
  jobId?: string;
  downloadUrl?: string;
  error?: string;
}

interface HtmlPageSettings {
  pageSize: "a4" | "a3" | "letter" | "legal" | "custom";
  customWidthMm: number;
  customHeightMm: number;
  orientation: "portrait" | "landscape" | "auto";
  margin: "default" | "narrow" | "none" | "custom";
  customMarginMm: number;
  printBackground: boolean;
  headerFooter: boolean;
  scale: number;
}

const DEFAULT_HTML_SAMPLE = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; color: #0f172a; margin: 0; }
    .hero { background: linear-gradient(135deg, #2563eb, #4f46e5); color: white; padding: 28px; border-radius: 12px; }
    .grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 16px; margin-top: 20px; }
    .card { border: 1px solid #cbd5e1; border-radius: 10px; padding: 16px; background: #f8fafc; }
  </style>
</head>
<body>
  <div class="hero">
    <h1 style="margin:0 0 8px 0;">PDFNext HTML to PDF</h1>
    <p style="margin:0; opacity:0.9;">Modern CSS Grid, Flexbox, SVG, and background graphics preserved.</p>
  </div>
  <div class="grid">
    <div class="card"><strong>Fast Rendering</strong><p>Headless Chromium engine with print CSS.</p></div>
    <div class="card"><strong>Secure</strong><p>SSRF-protected and auto-purged in 60 minutes.</p></div>
  </div>
</body>
</html>`;

const MAX_FILES = 20;
const MAX_SIZE_MB = 20;
const HTML_ACCEPT = ".html,.htm,.zip,text/html,application/zip";

export function HtmlToPdfTool() {
  const [inputTab, setInputTab] = useState<InputTab>("files");
  const [items, setItems] = useState<BatchHtmlItem[]>([]);
  const [htmlMarkup, setHtmlMarkup] = useState(DEFAULT_HTML_SAMPLE);
  const [showMarkupPreview, setShowMarkupPreview] = useState(true);
  const [webpageUrl, setWebpageUrl] = useState("");

  const [settings, setSettings] = useState<HtmlPageSettings>({
    pageSize: "a4",
    customWidthMm: 210,
    customHeightMm: 297,
    orientation: "portrait",
    margin: "default",
    customMarginMm: 15,
    printBackground: true,
    headerFooter: false,
    scale: 1.0,
  });

  const [isProcessing, setIsProcessing] = useState(false);
  const [isDownloadingZip, setIsDownloadingZip] = useState(false);
  const [showResultScreen, setShowResultScreen] = useState(false);
  const [singleResultUrl, setSingleResultUrl] = useState<string | null>(null);
  const [singleResultName, setSingleResultName] = useState("document.pdf");
  const [notice, setNotice] = useState<string | null>(null);
  const [isWorkspaceDragOver, setIsWorkspaceDragOver] = useState(false);

  const addMoreRef = useRef<HTMLInputElement>(null);
  const apiUrl = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000/api/v1";

  const addFiles = (incoming: File[]) => {
    setNotice(null);
    setShowResultScreen(false);
    const maxBytes = MAX_SIZE_MB * 1024 * 1024;
    const errs: string[] = [];
    let dupCount = 0;

    setItems((prev) => {
      const existing = new Set(prev.map((p) => `${p.file.name}::${p.file.size}::${p.file.lastModified}`));
      const next = [...prev];

      for (const file of incoming) {
        if (next.length >= MAX_FILES) {
          errs.push(`Maximum ${MAX_FILES} files allowed per batch.`);
          break;
        }
        const lower = file.name.toLowerCase();
        if (!lower.endsWith(".html") && !lower.endsWith(".htm") && !lower.endsWith(".zip")) {
          errs.push(`"${file.name}" is not .html, .htm, or .zip.`);
          continue;
        }
        if (file.size > maxBytes) {
          errs.push(`"${file.name}" exceeds ${MAX_SIZE_MB} MB limit.`);
          continue;
        }
        const key = `${file.name}::${file.size}::${file.lastModified}`;
        if (existing.has(key)) {
          dupCount += 1;
          continue;
        }
        existing.add(key);
        const base = file.name.replace(/\.(html|htm|zip)$/i, "") || "document";
        next.push({
          id: `${file.name}-${Date.now()}-${Math.random()}`,
          file,
          outputName: `${base}.pdf`,
          stage: "Waiting",
          progress: 0,
        });
      }
      if (dupCount > 0) errs.push(`Skipped ${dupCount} duplicate file(s).`);
      if (errs.length > 0) setNotice(errs.join(" "));
      return next;
    });
  };

  const pollJob = async (jobId: string, onProgress?: (pct: number) => void): Promise<string> => {
    return new Promise((resolve, reject) => {
      const tick = async () => {
        try {
          const res = await fetch(`${apiUrl}/jobs/${jobId}`, { credentials: "include" });
          if (!res.ok) throw new Error("Unable to check job status.");
          const st = await res.json();
          if (st.status === "completed") {
            resolve(`${apiUrl}/jobs/${jobId}/download`);
            return;
          }
          if (st.status === "failed") {
            reject(new Error(`Conversion failed (${st.error_code || "PROCESSING_FAILED"}).`));
            return;
          }
          onProgress?.(typeof st.progress === "number" ? st.progress : 50);
          setTimeout(tick, 750);
        } catch (err) {
          reject(err);
        }
      };
      tick();
    });
  };

  const processFileItem = async (item: BatchHtmlItem) => {
    setItems((prev) =>
      prev.map((x) => (x.id === item.id ? { ...x, stage: "Uploading", progress: 15, error: undefined } : x))
    );
    try {
      const fd = new FormData();
      fd.append("file", item.file);
      fd.append("tool_slug", "html-to-pdf");
      const upRes = await fetch(`${apiUrl}/uploads`, { method: "POST", body: fd, credentials: "include" });
      if (!upRes.ok) {
        const err = await upRes.json().catch(() => ({}));
        throw new Error(err?.detail?.error?.message || "Upload failed.");
      }
      const upData = await upRes.json();

      setItems((prev) => prev.map((x) => (x.id === item.id ? { ...x, stage: "Rendering", progress: 35 } : x)));
      const jr = await fetch(`${apiUrl}/jobs`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          tool_slug: "html-to-pdf",
          storage_path: upData.storage_path,
          original_name: item.file.name,
          size_bytes: upData.size_bytes,
          html_settings: settings,
        }),
      });
      if (!jr.ok) {
        const err = await jr.json().catch(() => ({}));
        throw new Error(err?.detail?.error?.message || "Failed to start job.");
      }
      const jData = await jr.json();
      const jobId = jData.job_id as string;

      const dlUrl = await pollJob(jobId, (pct) => {
        setItems((prev) =>
          prev.map((x) => (x.id === item.id ? { ...x, jobId, progress: Math.max(35, Math.min(95, pct)) } : x))
        );
      });

      setItems((prev) =>
        prev.map((x) =>
          x.id === item.id ? { ...x, jobId, stage: "Completed", progress: 100, downloadUrl: dlUrl } : x
        )
      );
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Conversion failed.";
      setItems((prev) => prev.map((x) => (x.id === item.id ? { ...x, stage: "Failed", progress: 0, error: msg } : x)));
    }
  };

  const runFilesBatch = async (retryIds?: string[]) => {
    const queue = items.filter((i) =>
      retryIds ? retryIds.includes(i.id) : i.stage === "Waiting" || i.stage === "Failed"
    );
    if (queue.length === 0) return;

    setIsProcessing(true);
    setNotice(null);
    let cursor = 0;
    const worker = async () => {
      while (cursor < queue.length) {
        await processFileItem(queue[cursor++]);
      }
    };
    await Promise.all(Array.from({ length: Math.min(2, queue.length) }, () => worker()));
    setIsProcessing(false);
    setShowResultScreen(true);
  };

  const runDirectMarkupOrUrl = async () => {
    setNotice(null);
    if (inputTab === "markup" && !htmlMarkup.trim()) {
      setNotice("Please enter HTML markup to convert.");
      return;
    }
    if (inputTab === "url" && !webpageUrl.trim()) {
      setNotice("Please enter a public http:// or https:// webpage URL.");
      return;
    }

    setIsProcessing(true);
    try {
      const payload =
        inputTab === "markup"
          ? {
              tool_slug: "html-to-pdf",
              original_name: "html-content.html",
              html_content: htmlMarkup,
              html_settings: settings,
            }
          : {
              tool_slug: "html-to-pdf",
              original_name: "webpage.html",
              webpage_url: webpageUrl.trim(),
              html_settings: settings,
            };

      const jr = await fetch(`${apiUrl}/jobs`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(payload),
      });
      if (!jr.ok) {
        const err = await jr.json().catch(() => ({}));
        throw new Error(err?.detail?.error?.message || "Failed to start conversion.");
      }
      const jData = await jr.json();
      const dlUrl = await pollJob(jData.job_id);
      setSingleResultUrl(dlUrl);
      setSingleResultName(inputTab === "url" ? "webpage.pdf" : "html-document.pdf");
      setShowResultScreen(true);
    } catch (err: unknown) {
      setNotice(err instanceof Error ? err.message : "Conversion failed.");
    } finally {
      setIsProcessing(false);
    }
  };

  const handleDownloadAllZip = async () => {
    const jobIds = items.filter((i) => i.stage === "Completed" && i.jobId).map((i) => i.jobId as string);
    if (jobIds.length < 2) return;
    setIsDownloadingZip(true);
    try {
      const res = await fetch(`${apiUrl}/jobs/batch-zip`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ job_ids: jobIds }),
      });
      if (!res.ok) throw new Error("Failed to create ZIP archive.");
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "PDFNext_html_to_pdf_files.zip";
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
    } catch (err: unknown) {
      setNotice(err instanceof Error ? err.message : "ZIP download failed.");
    } finally {
      setIsDownloadingZip(false);
    }
  };

  const clearAll = () => {
    setItems([]);
    setSingleResultUrl(null);
    setShowResultScreen(false);
    setNotice(null);
  };

  const completedItems = items.filter((i) => i.stage === "Completed" && i.downloadUrl);
  const failedItems = items.filter((i) => i.stage === "Failed");
  const totalBytes = items.reduce((s, i) => s + i.file.size, 0);

  // Global Result Screen
  if (showResultScreen && !isProcessing) {
    if (inputTab !== "files" && singleResultUrl) {
      return (
        <ProcessingResultScreen
          title="HTML to PDF Completed"
          statusDescription="Rendered your HTML content into a clean PDF document."
          downloadUrl={singleResultUrl}
          downloadFileName={singleResultName}
          downloadButtonLabel="Download PDF"
          isServerProcessed={true}
          toolSlug="html-to-pdf"
          onUpdateDownloadFileName={setSingleResultName}
          onStartOver={clearAll}
          onContinueEditing={() => setShowResultScreen(false)}
        />
      );
    }

    if (inputTab === "files" && completedItems.length > 0) {
      if (items.length === 1 || completedItems.length === 1) {
        const single = completedItems[0];
        return (
          <ProcessingResultScreen
            title="HTML to PDF Completed"
            statusDescription={`Converted "${single.file.name}" into a PDF document.`}
            downloadUrl={single.downloadUrl as string}
            downloadFileName={single.outputName}
            downloadButtonLabel="Download PDF"
            originalFileName={single.file.name}
            fileSize={single.file.size}
            isServerProcessed={true}
            toolSlug="html-to-pdf"
            onStartOver={clearAll}
            onContinueEditing={() => setShowResultScreen(false)}
          />
        );
      }

      return (
        <ProcessingResultScreen
          title={`${completedItems.length} HTML Files Converted to PDF`}
          statusDescription={`Successfully converted ${completedItems.length} of ${items.length} files.`}
          downloadUrl={completedItems[0].downloadUrl as string}
          downloadFileName="PDFNext_html_to_pdf_files.zip"
          downloadButtonLabel={`Download All as ZIP (${completedItems.length})`}
          onPrimaryDownload={handleDownloadAllZip}
          isPrimaryDownloadLoading={isDownloadingZip}
          fileSize={totalBytes}
          isServerProcessed={true}
          toolSlug="html-to-pdf"
          onStartOver={clearAll}
          onContinueEditing={() => setShowResultScreen(false)}
          secondaryActions={
            failedItems.length > 0 ? (
              <Button
                type="button"
                variant="outline"
                size="lg"
                onClick={() => runFilesBatch(failedItems.map((f) => f.id))}
                className="h-11 px-4 text-xs font-medium gap-1.5 rounded-xl"
              >
                <RefreshCw className="size-4" />
                <span>Retry Failed ({failedItems.length})</span>
              </Button>
            ) : undefined
          }
          customPreviewSlot={
            <Card className="border shadow-sm">
              <CardHeader className="pb-3 border-b flex flex-row items-center justify-between">
                <CardTitle className="text-sm font-semibold">
                  Converted PDFs ({completedItems.length} ready{failedItems.length > 0 ? `, ${failedItems.length} failed` : ""})
                </CardTitle>
                <Button
                  type="button"
                  size="sm"
                  disabled={isDownloadingZip}
                  onClick={handleDownloadAllZip}
                  className="h-8 text-xs gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white"
                >
                  {isDownloadingZip ? <Loader2 className="size-3.5 animate-spin" /> : <Archive className="size-3.5" />}
                  <span>Download All as ZIP</span>
                </Button>
              </CardHeader>
              <CardContent className="p-4 divide-y">
                {items.map((item) => (
                  <div key={item.id} className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold truncate">
                        {item.stage === "Completed" ? item.outputName : item.file.name}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {item.stage} â€¢ {formatBytes(item.file.size)}
                        {item.error ? ` â€” ${item.error}` : ""}
                      </p>
                    </div>
                    {item.stage === "Completed" && item.downloadUrl ? (
                      <Button size="sm" variant="outline" className="h-8 text-xs gap-1.5" asChild>
                        <a href={item.downloadUrl} download={item.outputName}>
                          <Download className="size-3.5" />
                          <span>Download PDF</span>
                        </a>
                      </Button>
                    ) : item.stage === "Failed" ? (
                      <Button size="sm" variant="outline" onClick={() => runFilesBatch([item.id])} className="h-8 text-xs gap-1">
                        <RefreshCw className="size-3.5" />
                        <span>Retry</span>
                      </Button>
                    ) : null}
                  </div>
                ))}
              </CardContent>
            </Card>
          }
        />
      );
    }
  }

  return (
    <div className="w-full max-w-6xl mx-auto flex flex-col gap-6">
      {/* Input Method Tabs */}
      <div className="flex flex-wrap items-center justify-center gap-2">
        {[
          { id: "files", label: "Upload HTML / ZIP Files", icon: Upload },
          { id: "markup", label: "Enter HTML Content", icon: FileCode2 },
          { id: "url", label: "Convert Webpage URL", icon: Globe },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = inputTab === tab.id;
          return (
            <Button
              key={tab.id}
              type="button"
              variant={active ? "default" : "outline"}
              size="sm"
              disabled={isProcessing}
              onClick={() => {
                setInputTab(tab.id as InputTab);
                setNotice(null);
              }}
              className="h-9 text-xs gap-1.5 rounded-xl"
            >
              <Icon className="size-3.5" />
              <span>{tab.label}</span>
            </Button>
          );
        })}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Active Input Workspace */}
        <div className="lg:col-span-8 flex flex-col gap-4">
          {inputTab === "files" && (
            <div
              className="relative"
              onDragOver={(e) => {
                if (items.length > 0 && e.dataTransfer.types.includes("Files")) {
                  e.preventDefault();
                  setIsWorkspaceDragOver(true);
                }
              }}
              onDragLeave={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                  setIsWorkspaceDragOver(false);
                }
              }}
              onDrop={(e) => {
                setIsWorkspaceDragOver(false);
                if (items.length > 0 && e.dataTransfer.files?.length) {
                  e.preventDefault();
                  addFiles(Array.from(e.dataTransfer.files));
                }
              }}
            >
              {isWorkspaceDragOver && (
                <div className="absolute inset-0 z-30 rounded-2xl border-2 border-dashed border-blue-500 bg-blue-50/85 dark:bg-blue-950/75 flex items-center justify-center pointer-events-none">
                  <p className="text-sm font-bold">Drop HTML or ZIP files to add</p>
                </div>
              )}

              <input
                ref={addMoreRef}
                type="file"
                accept={HTML_ACCEPT}
                multiple
                className="hidden"
                onChange={(e) => {
                  if (e.target.files) {
                    addFiles(Array.from(e.target.files));
                    e.target.value = "";
                  }
                }}
              />

              {items.length === 0 ? (
                <Dropzone
                  accept={HTML_ACCEPT}
                  multiple={true}
                  maxFiles={MAX_FILES}
                  maxSizeMB={MAX_SIZE_MB}
                  onFilesSelected={addFiles}
                />
              ) : (
                <Card className="border shadow-sm">
                  <CardHeader className="flex flex-row items-center justify-between pb-3 border-b">
                    <div className="flex items-center gap-2">
                      <CardTitle className="text-base font-semibold">
                        Selected Files ({items.length})
                      </CardTitle>
                      <Badge variant="outline" className="text-xs font-mono">
                        {formatBytes(totalBytes)}
                      </Badge>
                    </div>
                    <div className="flex items-center gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={isProcessing || items.length >= MAX_FILES}
                        onClick={() => addMoreRef.current?.click()}
                        className="text-xs h-8 gap-1"
                      >
                        <Plus className="size-3.5" />
                        <span>Add More Files</span>
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        disabled={isProcessing}
                        onClick={clearAll}
                        className="text-xs h-8 text-muted-foreground hover:text-destructive"
                      >
                        Clear All
                      </Button>
                    </div>
                  </CardHeader>

                  <CardContent className="p-4 divide-y">
                    {items.map((item) => (
                      <div key={item.id} className="py-3 first:pt-0 last:pb-0 flex flex-col gap-2">
                        <div className="flex items-center justify-between gap-3">
                          <div className="min-w-0">
                            <p className="text-sm font-semibold truncate">{item.file.name}</p>
                            <p className="text-xs text-muted-foreground">
                              {formatBytes(item.file.size)} â€¢ {item.stage}
                            </p>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            {item.stage === "Completed" && item.downloadUrl && (
                              <Button size="sm" variant="outline" className="h-8 text-xs gap-1" asChild>
                                <a href={item.downloadUrl} download={item.outputName}>
                                  <Download className="size-3.5" />
                                  <span>Download PDF</span>
                                </a>
                              </Button>
                            )}
                            {item.stage === "Failed" && (
                              <Button size="sm" variant="outline" onClick={() => runFilesBatch([item.id])} className="h-8 text-xs gap-1">
                                <RefreshCw className="size-3.5" />
                                <span>Retry</span>
                              </Button>
                            )}
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              disabled={isProcessing}
                              onClick={() => setItems((p) => p.filter((x) => x.id !== item.id))}
                              className="size-8 text-muted-foreground hover:text-destructive"
                            >
                              <Trash2 className="size-3.5" />
                            </Button>
                          </div>
                        </div>
                        {item.stage === "Rendering" && <Progress value={item.progress} className="h-1.5" />}
                        {item.error && <p className="text-xs text-destructive">{item.error}</p>}
                      </div>
                    ))}
                  </CardContent>
                </Card>
              )}
            </div>
          )}

          {inputTab === "markup" && (
            <Card className="border shadow-sm">
              <CardHeader className="flex flex-row items-center justify-between pb-3 border-b">
                <CardTitle className="text-base font-semibold">HTML Markup Editor</CardTitle>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setShowMarkupPreview((p) => !p)}
                    className="h-8 text-xs gap-1"
                  >
                    <Eye className="size-3.5" />
                    <span>{showMarkupPreview ? "Hide Preview" : "Show Preview"}</span>
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setHtmlMarkup("")}
                    className="h-8 text-xs gap-1 text-muted-foreground"
                  >
                    <RotateCcw className="size-3.5" />
                    <span>Clear</span>
                  </Button>
                </div>
              </CardHeader>
              <CardContent className="p-4 flex flex-col gap-4">
                <textarea
                  value={htmlMarkup}
                  onChange={(e) => setHtmlMarkup(e.target.value)}
                  rows={10}
                  disabled={isProcessing}
                  aria-label="HTML markup input"
                  className="w-full rounded-xl border border-input bg-background p-3.5 font-mono text-xs leading-relaxed"
                />
                {showMarkupPreview && (
                  <div className="flex flex-col gap-1.5">
                    <Label className="text-xs font-semibold">Live Sandboxed Preview</Label>
                    <iframe
                      title="HTML Preview"
                      sandbox=""
                      srcDoc={htmlMarkup}
                      className="w-full h-56 rounded-xl border bg-white"
                    />
                  </div>
                )}
              </CardContent>
            </Card>
          )}

          {inputTab === "url" && (
            <Card className="border shadow-sm">
              <CardHeader className="pb-3 border-b">
                <CardTitle className="text-base font-semibold">Public Webpage URL</CardTitle>
              </CardHeader>
              <CardContent className="p-4 flex flex-col gap-3">
                <Label htmlFor="webpage-url" className="text-xs font-semibold">
                  Enter Webpage URL (https://...)
                </Label>
                <Input
                  id="webpage-url"
                  type="url"
                  placeholder="https://example.com/article"
                  value={webpageUrl}
                  disabled={isProcessing}
                  onChange={(e) => setWebpageUrl(e.target.value)}
                  className="h-10 text-sm"
                />
                <p className="text-xs text-muted-foreground">
                  Only public HTTP/HTTPS webpages are permitted. Private, loopback, and metadata IP ranges are blocked for SSRF safety.
                </p>
              </CardContent>
            </Card>
          )}

          {notice && (
            <div className="flex items-center gap-2 p-3 text-xs text-destructive bg-destructive/10 rounded-xl border border-destructive/20">
              <AlertCircle className="size-4 shrink-0" />
              <span>{notice}</span>
            </div>
          )}
        </div>

        {/* Right: PDF Page Settings */}
        <div className="lg:col-span-4 flex flex-col gap-4">
          <Card className="border shadow-sm">
            <CardHeader className="pb-3 border-b">
              <CardTitle className="text-sm font-semibold">PDF Page Settings</CardTitle>
            </CardHeader>
            <CardContent className="p-4 flex flex-col gap-3.5">
              <div className="grid grid-cols-2 gap-3">
                <div className="flex flex-col gap-1.5">
                  <Label className="text-xs font-semibold">Page Size</Label>
                  <select
                    value={settings.pageSize}
                    disabled={isProcessing}
                    onChange={(e) =>
                      setSettings((s) => ({ ...s, pageSize: e.target.value as HtmlPageSettings["pageSize"] }))
                    }
                    className="flex h-8 rounded-md border border-input bg-background px-2 text-xs"
                  >
                    <option value="a4">A4</option>
                    <option value="a3">A3</option>
                    <option value="letter">Letter</option>
                    <option value="legal">Legal</option>
                    <option value="custom">Custom (mm)</option>
                  </select>
                </div>

                <div className="flex flex-col gap-1.5">
                  <Label className="text-xs font-semibold">Orientation</Label>
                  <select
                    value={settings.orientation}
                    disabled={isProcessing}
                    onChange={(e) =>
                      setSettings((s) => ({ ...s, orientation: e.target.value as HtmlPageSettings["orientation"] }))
                    }
                    className="flex h-8 rounded-md border border-input bg-background px-2 text-xs"
                  >
                    <option value="portrait">Portrait</option>
                    <option value="landscape">Landscape</option>
                    <option value="auto">Automatic</option>
                  </select>
                </div>
              </div>

              {settings.pageSize === "custom" && (
                <div className="grid grid-cols-2 gap-3">
                  <Input
                    type="number"
                    min={50}
                    max={1000}
                    value={settings.customWidthMm}
                    onChange={(e) => setSettings((s) => ({ ...s, customWidthMm: Number(e.target.value) || 210 }))}
                    className="h-8 text-xs"
                    placeholder="Width mm"
                  />
                  <Input
                    type="number"
                    min={50}
                    max={1000}
                    value={settings.customHeightMm}
                    onChange={(e) => setSettings((s) => ({ ...s, customHeightMm: Number(e.target.value) || 297 }))}
                    className="h-8 text-xs"
                    placeholder="Height mm"
                  />
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div className="flex flex-col gap-1.5">
                  <Label className="text-xs font-semibold">Margins</Label>
                  <select
                    value={settings.margin}
                    disabled={isProcessing}
                    onChange={(e) =>
                      setSettings((s) => ({ ...s, margin: e.target.value as HtmlPageSettings["margin"] }))
                    }
                    className="flex h-8 rounded-md border border-input bg-background px-2 text-xs"
                  >
                    <option value="default">Default (15mm)</option>
                    <option value="narrow">Narrow (8mm)</option>
                    <option value="none">None (0mm)</option>
                    <option value="custom">Custom (mm)</option>
                  </select>
                </div>

                <div className="flex flex-col gap-1.5">
                  <Label className="text-xs font-semibold">Scale ({Math.round(settings.scale * 100)}%)</Label>
                  <input
                    type="range"
                    min={0.5}
                    max={1.5}
                    step={0.1}
                    value={settings.scale}
                    disabled={isProcessing}
                    onChange={(e) => setSettings((s) => ({ ...s, scale: Number(e.target.value) }))}
                    className="w-full mt-1.5 accent-blue-600"
                  />
                </div>
              </div>

              {settings.margin === "custom" && (
                <Input
                  type="number"
                  min={0}
                  max={60}
                  value={settings.customMarginMm}
                  onChange={(e) => setSettings((s) => ({ ...s, customMarginMm: Number(e.target.value) || 15 }))}
                  className="h-8 text-xs"
                  placeholder="Margin (mm)"
                />
              )}

              <label className="flex items-center justify-between text-xs p-2 rounded-lg border bg-muted/20 cursor-pointer">
                <span>Print background graphics</span>
                <input
                  type="checkbox"
                  checked={settings.printBackground}
                  onChange={(e) => setSettings((s) => ({ ...s, printBackground: e.target.checked }))}
                  className="size-4 accent-blue-600"
                />
              </label>

              <label className="flex items-center justify-between text-xs p-2 rounded-lg border bg-muted/20 cursor-pointer">
                <span>Include headers &amp; page numbers</span>
                <input
                  type="checkbox"
                  checked={settings.headerFooter}
                  onChange={(e) => setSettings((s) => ({ ...s, headerFooter: e.target.checked }))}
                  className="size-4 accent-blue-600"
                />
              </label>

              <div className="pt-2 border-t flex flex-col gap-3">
                <Button
                  type="button"
                  size="lg"
                  disabled={isProcessing || (inputTab === "files" && items.length === 0)}
                  onClick={() => (inputTab === "files" ? runFilesBatch() : runDirectMarkupOrUrl())}
                  className="w-full h-11 text-sm font-semibold gap-2"
                >
                  {isProcessing ? (
                    <>
                      <Loader2 className="size-4 animate-spin" />
                      <span>Converting...</span>
                    </>
                  ) : (
                    <>
                      <FileCode2 className="size-4" />
                      <span>Convert to PDF</span>
                    </>
                  )}
                </Button>

                <span className="text-[11px] text-muted-foreground flex items-center gap-1.5">
                  <Shield className="size-3.5 text-emerald-600 shrink-0" />
                  SSRF-protected rendering â€¢ 60-minute auto-purge.
                </span>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
