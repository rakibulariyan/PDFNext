"use client";

import React, { useState, useEffect, useRef, useMemo } from "react";
import {
  Sidebar,
  Search,
  ZoomIn,
  ZoomOut,
  Maximize2,
  ChevronLeft,
  ChevronRight,
  RotateCw,
  Printer,
  Download,
  MoreVertical,
  X,
  FileText,
  Info,
  Check,
  Eye,
  EyeOff,
  Bookmark,
  Pin,
  PinOff,
  Sliders,
  Sparkles,
  Layers,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatBytes } from "@/lib/utils";

interface AdvancedPdfViewerProps {
  pdfBuffer: ArrayBuffer;
  fileName: string;
  downloadUrl: string;
}

interface PdfMetadata {
  fileName: string;
  fileSize: number;
  totalPages: number;
  pdfVersion: string;
  pageSize: string;
  creationDate?: string;
  modificationDate?: string;
  author?: string;
  producer?: string;
}

interface BookmarkItem {
  title: string;
  dest?: any;
  items?: BookmarkItem[];
}

export function AdvancedPdfViewer({
  pdfBuffer,
  fileName,
  downloadUrl,
}: AdvancedPdfViewerProps) {
  const [pdfJsDoc, setPdfJsDoc] = useState<any>(null);
  const [totalPages, setTotalPages] = useState<number>(1);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [scale, setScale] = useState<number>(1.15);
  const [rotation, setRotation] = useState<number>(0);
  const [isSidebarOpen, setIsSidebarOpen] = useState<boolean>(false);
  const [sidebarTab, setSidebarTab] = useState<"thumbnails" | "bookmarks">("thumbnails");
  const [bookmarks, setBookmarks] = useState<BookmarkItem[]>([]);
  const [isToolbarPinned, setIsToolbarPinned] = useState<boolean>(true);
  const [hideAnnotations, setHideAnnotations] = useState<boolean>(false);
  const [isPropertiesModalOpen, setIsPropertiesModalOpen] = useState<boolean>(false);
  const [metadata, setMetadata] = useState<PdfMetadata | null>(null);
  const [isSettingsOpen, setIsSettingsOpen] = useState<boolean>(false);

  // Search state
  const [isSearchOpen, setIsSearchOpen] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [searchResults, setSearchResults] = useState<{ page: number; count: number }[]>([]);
  const [activeSearchIndex, setActiveSearchIndex] = useState<number>(0);
  const [isSearching, setIsSearching] = useState<boolean>(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const thumbnailCanvasRefs = useRef<{ [key: number]: HTMLCanvasElement | null }>({});
  const activeRenderTaskRef = useRef<any>(null);
  const settingsMenuRef = useRef<HTMLDivElement | null>(null);

  // Load PDF.js Document
  useEffect(() => {
    let isMounted = true;
    (async () => {
      try {
        const pdfjsLib = await import("pdfjs-dist");
        pdfjsLib.GlobalWorkerOptions.workerSrc = `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/${pdfjsLib.version}/pdf.worker.min.js`;

        // Always slice buffer to prevent detached buffer issues
        const loadingTask = pdfjsLib.getDocument({
          data: new Uint8Array(pdfBuffer.slice(0)),
        });
        const doc = await loadingTask.promise;
        if (!isMounted) return;

        setPdfJsDoc(doc);
        setTotalPages(doc.numPages);
        setCurrentPage(1);

        // Fetch Metadata & Bookmarks
        try {
          const meta = await doc.getMetadata();
          const page1 = await doc.getPage(1);
          const vp = page1.getViewport({ scale: 1 });
          const dims = `${Math.round(vp.width)} × ${Math.round(vp.height)} pt`;

          // Detect standard size label
          let sizeLabel = dims;
          if (Math.abs(vp.width - 612) < 5 && Math.abs(vp.height - 792) < 5) {
            sizeLabel = `Letter (${dims})`;
          } else if (Math.abs(vp.width - 595) < 5 && Math.abs(vp.height - 842) < 5) {
            sizeLabel = `A4 (${dims})`;
          }

          const info = meta?.info as any;
          setMetadata({
            fileName,
            fileSize: pdfBuffer.byteLength,
            totalPages: doc.numPages,
            pdfVersion: info?.PDFFormatVersion ? `PDF ${info.PDFFormatVersion}` : "PDF 1.7",
            pageSize: sizeLabel,
            creationDate: info?.CreationDate ? String(info.CreationDate) : undefined,
            modificationDate: info?.ModDate ? String(info.ModDate) : undefined,
            author: info?.Author || undefined,
            producer: info?.Producer || undefined,
          });
        } catch (e) {
          console.warn("[AdvancedPdfViewer] Could not read metadata:", e);
        }

        // Fetch Outline / Bookmarks
        try {
          const outline = await doc.getOutline();
          if (outline && outline.length > 0) {
            setBookmarks(outline as BookmarkItem[]);
          } else {
            setBookmarks([]);
          }
        } catch {
          setBookmarks([]);
        }
      } catch (err) {
        console.error("[AdvancedPdfViewer] Failed to load PDF:", err);
      }
    })();

    return () => {
      isMounted = false;
    };
  }, [pdfBuffer, fileName]);

  // Click outside listener for Settings Menu
  useEffect(() => {
    if (!isSettingsOpen) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (settingsMenuRef.current && !settingsMenuRef.current.contains(e.target as Node)) {
        setIsSettingsOpen(false);
      }
    };
    document.addEventListener("mousedown", handlePointerDown);
    return () => document.removeEventListener("mousedown", handlePointerDown);
  }, [isSettingsOpen]);

  // Render Current Page
  useEffect(() => {
    if (!pdfJsDoc || !canvasRef.current) return;
    let isMounted = true;

    if (activeRenderTaskRef.current) {
      try {
        activeRenderTaskRef.current.cancel();
      } catch {}
      activeRenderTaskRef.current = null;
    }

    pdfJsDoc.getPage(currentPage).then(async (page: any) => {
      if (!isMounted) return;
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      const viewport = page.getViewport({ scale, rotation });
      canvas.width = viewport.width;
      canvas.height = viewport.height;

      const renderTask = page.render({ canvasContext: ctx, viewport });
      activeRenderTaskRef.current = renderTask;

      try {
        await renderTask.promise;
      } catch (err: any) {
        if (err?.name !== "RenderingCancelledException") {
          console.error("[AdvancedPdfViewer] Page render error:", err);
        }
      } finally {
        if (activeRenderTaskRef.current === renderTask) {
          activeRenderTaskRef.current = null;
        }
      }
    });

    return () => {
      isMounted = false;
      if (activeRenderTaskRef.current) {
        try {
          activeRenderTaskRef.current.cancel();
        } catch {}
        activeRenderTaskRef.current = null;
      }
    };
  }, [pdfJsDoc, currentPage, scale, rotation]);

  // Render Thumbnails when Sidebar is opened
  useEffect(() => {
    if (!isSidebarOpen || !pdfJsDoc || sidebarTab !== "thumbnails") return;
    let isMounted = true;

    for (let p = 1; p <= Math.min(totalPages, 50); p++) {
      const pageNum = p;
      pdfJsDoc.getPage(pageNum).then(async (page: any) => {
        if (!isMounted) return;
        const thumbCanvas = thumbnailCanvasRefs.current[pageNum];
        if (!thumbCanvas) return;
        const ctx = thumbCanvas.getContext("2d");
        if (!ctx) return;

        const vp = page.getViewport({ scale: 0.2 });
        thumbCanvas.width = vp.width;
        thumbCanvas.height = vp.height;

        try {
          await page.render({ canvasContext: ctx, viewport: vp }).promise;
        } catch {}
      });
    }

    return () => {
      isMounted = false;
    };
  }, [isSidebarOpen, pdfJsDoc, totalPages, sidebarTab]);

  // Search in PDF
  const handleSearch = async () => {
    if (!pdfJsDoc || !searchQuery.trim()) return;
    setIsSearching(true);
    const query = searchQuery.trim().toLowerCase();
    const hits: { page: number; count: number }[] = [];

    try {
      for (let p = 1; p <= totalPages; p++) {
        const page = await pdfJsDoc.getPage(p);
        const textContent = await page.getTextContent();
        const pageText = textContent.items.map((i: any) => i.str).join(" ").toLowerCase();
        const occurrences = (pageText.match(new RegExp(query, "g")) || []).length;
        if (occurrences > 0) {
          hits.push({ page: p, count: occurrences });
        }
      }
      setSearchResults(hits);
      setActiveSearchIndex(0);
      if (hits.length > 0) {
        setCurrentPage(hits[0].page);
      }
    } catch (e) {
      console.error("[AdvancedPdfViewer] Search error:", e);
    } finally {
      setIsSearching(false);
    }
  };

  const handleNextSearchHit = () => {
    if (searchResults.length === 0) return;
    const nextIdx = (activeSearchIndex + 1) % searchResults.length;
    setActiveSearchIndex(nextIdx);
    setCurrentPage(searchResults[nextIdx].page);
  };

  const handlePrevSearchHit = () => {
    if (searchResults.length === 0) return;
    const prevIdx = (activeSearchIndex - 1 + searchResults.length) % searchResults.length;
    setActiveSearchIndex(prevIdx);
    setCurrentPage(searchResults[prevIdx].page);
  };

  const handlePrint = () => {
    const printWindow = window.open(downloadUrl, "_blank");
    if (printWindow) {
      printWindow.focus();
      printWindow.print();
    }
  };

  return (
    <div className="relative flex flex-col w-full h-[650px] sm:h-[720px] rounded-2xl overflow-hidden border border-zinc-800 bg-zinc-950 shadow-2xl">
      {/* 1. Dark Professional Viewer Toolbar */}
      <div
        className={`${
          isToolbarPinned ? "sticky top-0 z-30" : "relative z-10"
        } bg-zinc-900 border-b border-zinc-800 px-3 py-2 flex items-center justify-between text-zinc-200 select-none text-xs gap-2 flex-wrap transition-all shadow-md`}
      >
        {/* Left Toolbar Controls: TOC, Search, Page Navigation */}
        <div className="flex items-center gap-1.5 flex-wrap">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setIsSidebarOpen(!isSidebarOpen)}
            className={`h-7 px-2 gap-1.5 text-xs text-zinc-300 hover:text-white hover:bg-zinc-800 rounded-lg ${
              isSidebarOpen ? "bg-zinc-800 text-white ring-1 ring-zinc-700" : ""
            }`}
            title="Toggle Table of Contents / Page Thumbnails"
          >
            <Sidebar className="size-3.5" />
            <span className="hidden sm:inline">Thumbnails</span>
          </Button>

          <Button
            variant="ghost"
            size="sm"
            onClick={() => setIsSearchOpen(!isSearchOpen)}
            className={`h-7 w-7 p-0 text-zinc-300 hover:text-white hover:bg-zinc-800 rounded-lg ${
              isSearchOpen ? "bg-zinc-800 text-white" : ""
            }`}
            title="Search in document"
          >
            <Search className="size-3.5" />
          </Button>

          <div className="w-[1px] h-4 bg-zinc-800 mx-1 hidden sm:block" />

          {/* Page Selector & Total */}
          <div className="flex items-center gap-1">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              disabled={currentPage <= 1}
              className="h-7 w-7 p-0 text-zinc-300 hover:text-white hover:bg-zinc-800 rounded-lg disabled:opacity-30"
              title="Previous page"
            >
              <ChevronLeft className="size-4" />
            </Button>

            <div className="flex items-center gap-1 font-mono text-zinc-300">
              <input
                type="number"
                min={1}
                max={totalPages}
                value={currentPage}
                onChange={(e) => {
                  const val = parseInt(e.target.value, 10);
                  if (!isNaN(val) && val >= 1 && val <= totalPages) {
                    setCurrentPage(val);
                  }
                }}
                className="w-9 h-7 text-center bg-zinc-800 border border-zinc-700 rounded text-xs text-white outline-none focus:ring-1 focus:ring-emerald-500 font-mono"
              />
              <span className="text-zinc-500">/</span>
              <span>{totalPages}</span>
            </div>

            <Button
              variant="ghost"
              size="sm"
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              disabled={currentPage >= totalPages}
              className="h-7 w-7 p-0 text-zinc-300 hover:text-white hover:bg-zinc-800 rounded-lg disabled:opacity-30"
              title="Next page"
            >
              <ChevronRight className="size-4" />
            </Button>
          </div>
        </div>

        {/* Center Toolbar Controls: Zoom, Fit, Rotate */}
        <div className="flex items-center gap-1.5 flex-wrap">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setScale((s) => Math.max(0.5, Math.round((s - 0.15) * 100) / 100))}
            disabled={scale <= 0.5}
            className="h-7 w-7 p-0 text-zinc-300 hover:text-white hover:bg-zinc-800 rounded-lg"
            title="Zoom out"
          >
            <ZoomOut className="size-3.5" />
          </Button>

          <span className="w-11 text-center font-mono text-[11px] text-zinc-300">
            {Math.round(scale * 100)}%
          </span>

          <Button
            variant="ghost"
            size="sm"
            onClick={() => setScale((s) => Math.min(2.5, Math.round((s + 0.15) * 100) / 100))}
            disabled={scale >= 2.5}
            className="h-7 w-7 p-0 text-zinc-300 hover:text-white hover:bg-zinc-800 rounded-lg"
            title="Zoom in"
          >
            <ZoomIn className="size-3.5" />
          </Button>

          <Button
            variant="ghost"
            size="sm"
            onClick={() => setScale(1.4)}
            className="h-7 px-2 text-[11px] text-zinc-300 hover:text-white hover:bg-zinc-800 rounded-lg hidden sm:inline-flex"
            title="Fit to width"
          >
            Fit Width
          </Button>

          <Button
            variant="ghost"
            size="sm"
            onClick={() => setScale(0.95)}
            className="h-7 px-2 text-[11px] text-zinc-300 hover:text-white hover:bg-zinc-800 rounded-lg hidden sm:inline-flex"
            title="Fit page"
          >
            <Maximize2 className="size-3 mr-1" /> Fit Page
          </Button>

          <Button
            variant="ghost"
            size="sm"
            onClick={() => setRotation((r) => (r + 90) % 360)}
            className="h-7 w-7 p-0 text-zinc-300 hover:text-white hover:bg-zinc-800 rounded-lg"
            title="Rotate page 90 degrees clockwise"
          >
            <RotateCw className="size-3.5" />
          </Button>
        </div>

        {/* Right Toolbar Controls: Annotation toggle, Print, Download, More Settings */}
        <div className="flex items-center gap-1">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setHideAnnotations(!hideAnnotations)}
            className={`h-7 px-2 text-xs gap-1.5 rounded-lg ${
              hideAnnotations
                ? "bg-amber-500/10 text-amber-400 border border-amber-500/30"
                : "text-zinc-300 hover:text-white hover:bg-zinc-800"
            }`}
            title={hideAnnotations ? "Show annotations" : "Hide all annotations"}
          >
            {hideAnnotations ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />}
            <span className="hidden md:inline">{hideAnnotations ? "Hidden" : "Annotations"}</span>
          </Button>

          <Button
            variant="ghost"
            size="sm"
            onClick={handlePrint}
            className="h-7 w-7 p-0 text-zinc-300 hover:text-white hover:bg-zinc-800 rounded-lg"
            title="Print document"
          >
            <Printer className="size-3.5" />
          </Button>

          <Button
            variant="ghost"
            size="sm"
            asChild
            className="h-7 w-7 p-0 text-zinc-300 hover:text-white hover:bg-zinc-800 rounded-lg"
            title="Download document"
          >
            <a href={downloadUrl} download={fileName}>
              <Download className="size-3.5" />
            </a>
          </Button>

          {/* More Settings Menu */}
          <div ref={settingsMenuRef} className="relative">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setIsSettingsOpen(!isSettingsOpen)}
              className="h-7 w-7 p-0 text-zinc-300 hover:text-white hover:bg-zinc-800 rounded-lg"
              title="More options & document properties"
            >
              <MoreVertical className="size-3.5" />
            </Button>

            {isSettingsOpen && (
              <div className="absolute right-0 top-full mt-1.5 w-60 bg-zinc-900 border border-zinc-800 rounded-xl shadow-2xl p-1.5 z-50 animate-in fade-in zoom-in-95 duration-150">
                <div className="flex flex-col gap-0.5 text-xs text-zinc-200">
                  {/* Pin Toolbar Option */}
                  <button
                    onClick={() => {
                      setIsToolbarPinned(!isToolbarPinned);
                      setIsSettingsOpen(false);
                    }}
                    className="flex items-center justify-between px-3 py-2 rounded-lg hover:bg-zinc-800 text-left transition-colors"
                  >
                    <div className="flex items-center gap-2">
                      {isToolbarPinned ? <PinOff className="size-3.5 text-emerald-400" /> : <Pin className="size-3.5" />}
                      <span>Pin Toolbar</span>
                    </div>
                    <span className="text-[10px] text-zinc-500 font-mono">
                      {isToolbarPinned ? "Pinned" : "Floating"}
                    </span>
                  </button>

                  {/* Hide All Annotations Toggle */}
                  <button
                    onClick={() => {
                      setHideAnnotations(!hideAnnotations);
                      setIsSettingsOpen(false);
                    }}
                    className="flex items-center justify-between px-3 py-2 rounded-lg hover:bg-zinc-800 text-left transition-colors"
                  >
                    <div className="flex items-center gap-2">
                      {hideAnnotations ? <Eye className="size-3.5 text-amber-400" /> : <EyeOff className="size-3.5" />}
                      <span>Hide Annotations</span>
                    </div>
                    {hideAnnotations && <Check className="size-3.5 text-amber-400" />}
                  </button>

                  <div className="w-full h-[1px] bg-zinc-800 my-1" />

                  {/* View Document Properties */}
                  <button
                    onClick={() => {
                      setIsPropertiesModalOpen(true);
                      setIsSettingsOpen(false);
                    }}
                    className="flex items-center gap-2 px-3 py-2 rounded-lg hover:bg-zinc-800 text-left transition-colors text-zinc-200"
                  >
                    <Info className="size-3.5 text-blue-400" />
                    <span>View Document Properties</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 2. Interactive Search Floating Bar */}
      {isSearchOpen && (
        <div className="absolute top-11 right-4 z-40 bg-zinc-900 border border-zinc-700/80 rounded-xl shadow-2xl p-2 flex items-center gap-2 text-xs text-white animate-in slide-in-from-top-2 duration-150">
          <input
            type="text"
            placeholder="Search in document..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && handleSearch()}
            autoFocus
            className="bg-zinc-800 border border-zinc-700 rounded-lg px-2.5 py-1 text-xs text-white placeholder-zinc-500 outline-none focus:ring-1 focus:ring-emerald-500 w-44 sm:w-56"
          />
          <Button
            size="sm"
            onClick={handleSearch}
            disabled={isSearching || !searchQuery.trim()}
            className="h-7 px-2.5 text-xs bg-emerald-600 hover:bg-emerald-700 text-white font-medium"
          >
            Find
          </Button>

          {searchResults.length > 0 && (
            <div className="flex items-center gap-1 font-mono text-[11px] text-zinc-400">
              <span>{activeSearchIndex + 1}/{searchResults.length}</span>
              <button
                onClick={handlePrevSearchHit}
                className="hover:text-white p-0.5 rounded"
                title="Previous match"
              >
                ▲
              </button>
              <button
                onClick={handleNextSearchHit}
                className="hover:text-white p-0.5 rounded"
                title="Next match"
              >
                ▼
              </button>
            </div>
          )}

          <button
            onClick={() => setIsSearchOpen(false)}
            className="text-zinc-500 hover:text-zinc-300 p-1"
          >
            <X className="size-3.5" />
          </button>
        </div>
      )}

      {/* 3. Main Viewer Body (TOC Sidebar + Canvas Document Workspace) */}
      <div className="relative flex flex-1 w-full overflow-hidden">
        {/* Table of Contents Collapsible Left Sidebar */}
        {isSidebarOpen && (
          <aside className="w-48 sm:w-56 shrink-0 bg-zinc-900/95 border-r border-zinc-800 flex flex-col h-full z-20 animate-in slide-in-from-left duration-200">
            {/* Sidebar Header with Tabs & Close Button */}
            <div className="flex items-center justify-between px-3 py-2 border-b border-zinc-800">
              <div className="flex items-center gap-1">
                <button
                  onClick={() => setSidebarTab("thumbnails")}
                  className={`px-2 py-1 rounded-md text-[11px] font-medium transition-colors ${
                    sidebarTab === "thumbnails"
                      ? "bg-zinc-800 text-white"
                      : "text-zinc-400 hover:text-zinc-200"
                  }`}
                >
                  Pages
                </button>
                {bookmarks.length > 0 && (
                  <button
                    onClick={() => setSidebarTab("bookmarks")}
                    className={`px-2 py-1 rounded-md text-[11px] font-medium transition-colors ${
                      sidebarTab === "bookmarks"
                        ? "bg-zinc-800 text-white"
                        : "text-zinc-400 hover:text-zinc-200"
                    }`}
                  >
                    Outline
                  </button>
                )}
              </div>
              <button
                onClick={() => setIsSidebarOpen(false)}
                className="text-zinc-400 hover:text-zinc-200 p-1 rounded-md hover:bg-zinc-800"
                title="Close sidebar"
              >
                <X className="size-3.5" />
              </button>
            </div>

            {/* Sidebar Content */}
            <div className="flex-1 overflow-y-auto p-3 flex flex-col gap-3">
              {sidebarTab === "thumbnails" ? (
                /* Thumbnails List */
                Array.from({ length: totalPages }, (_, i) => i + 1).map((pg) => {
                  const isCurrent = pg === currentPage;
                  return (
                    <div
                      key={pg}
                      onClick={() => setCurrentPage(pg)}
                      className={`flex flex-col items-center gap-1 cursor-pointer group p-1.5 rounded-xl transition-all ${
                        isCurrent
                          ? "bg-emerald-500/10 ring-2 ring-emerald-500 shadow-md"
                          : "hover:bg-zinc-800/60"
                      }`}
                    >
                      <div className="relative bg-white rounded shadow-sm overflow-hidden border border-zinc-700 w-full aspect-[1/1.3] flex items-center justify-center">
                        <canvas
                          ref={(el) => {
                            thumbnailCanvasRefs.current[pg] = el;
                          }}
                          className="w-full h-full object-contain block"
                        />
                      </div>
                      <span
                        className={`text-[10px] font-mono ${
                          isCurrent ? "font-bold text-emerald-400" : "text-zinc-400 group-hover:text-zinc-200"
                        }`}
                      >
                        Page {pg}
                      </span>
                    </div>
                  );
                })
              ) : (
                /* Bookmarks / Outline List */
                <div className="flex flex-col gap-1 text-xs">
                  {bookmarks.map((bm, idx) => (
                    <div
                      key={idx}
                      className="flex items-center gap-2 p-2 rounded-lg hover:bg-zinc-800 text-zinc-300 hover:text-white cursor-pointer truncate"
                      onClick={() => {
                        // If dest page number is available
                        if (typeof bm.dest === "number") {
                          setCurrentPage(bm.dest);
                        }
                      }}
                      title={bm.title}
                    >
                      <Bookmark className="size-3 text-emerald-400 shrink-0" />
                      <span className="truncate">{bm.title}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </aside>
        )}

        {/* Scrollable PDF Document Canvas Viewport */}
        <div
          ref={containerRef}
          className="relative flex-1 bg-[#2a2c30] p-6 overflow-auto flex justify-center items-start"
        >
          <div
            className={`relative bg-white shadow-2xl rounded-sm transition-opacity ${
              hideAnnotations ? "opacity-95" : "opacity-100"
            }`}
          >
            <canvas ref={canvasRef} className="block select-none" />
          </div>
        </div>
      </div>

      {/* 4. Document Properties Modal */}
      {isPropertiesModalOpen && metadata && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in duration-150"
        >
          <div className="w-full max-w-lg bg-zinc-900 border border-zinc-800 rounded-2xl shadow-2xl p-6 text-zinc-100 flex flex-col gap-4">
            <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                <Info className="size-4 text-emerald-400" />
                Document Properties
              </h3>
              <button
                onClick={() => setIsPropertiesModalOpen(false)}
                className="text-zinc-400 hover:text-white p-1 rounded-md hover:bg-zinc-800"
              >
                <X className="size-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-y-3 gap-x-4 text-xs">
              <div className="flex flex-col">
                <span className="text-zinc-500">File Name</span>
                <span className="font-medium text-white truncate font-mono" title={metadata.fileName}>
                  {metadata.fileName}
                </span>
              </div>

              <div className="flex flex-col">
                <span className="text-zinc-500">File Size</span>
                <span className="font-medium text-white font-mono">{formatBytes(metadata.fileSize)}</span>
              </div>

              <div className="flex flex-col">
                <span className="text-zinc-500">Page Count</span>
                <span className="font-medium text-white font-mono">{metadata.totalPages} pages</span>
              </div>

              <div className="flex flex-col">
                <span className="text-zinc-500">PDF Version</span>
                <span className="font-medium text-white font-mono">{metadata.pdfVersion}</span>
              </div>

              <div className="flex flex-col">
                <span className="text-zinc-500">Page Dimensions</span>
                <span className="font-medium text-white font-mono">{metadata.pageSize}</span>
              </div>

              <div className="flex flex-col">
                <span className="text-zinc-500">Author</span>
                <span className="font-medium text-white">{metadata.author || "Not specified"}</span>
              </div>

              {metadata.creationDate && (
                <div className="flex flex-col col-span-2">
                  <span className="text-zinc-500">Created</span>
                  <span className="font-mono text-zinc-300 text-[11px] truncate">{metadata.creationDate}</span>
                </div>
              )}

              {metadata.modificationDate && (
                <div className="flex flex-col col-span-2">
                  <span className="text-zinc-500">Modified</span>
                  <span className="font-mono text-zinc-300 text-[11px] truncate">{metadata.modificationDate}</span>
                </div>
              )}
            </div>

            <div className="flex justify-end pt-2 border-t border-zinc-800">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setIsPropertiesModalOpen(false)}
                className="h-8 px-4 text-xs bg-zinc-800 border-zinc-700 text-white hover:bg-zinc-700"
              >
                Close
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
