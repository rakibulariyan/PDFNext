"use client";

import React, { useState, useRef, useEffect, useMemo } from "react";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import {
  FileText,
  Download,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Type,
  PenTool,
  Highlighter,
  Image as ImageIcon,
  Eraser,
  ChevronLeft,
  ChevronRight,
  Trash2,
  Sparkles,
  Layers,
  Edit3,
  AlertTriangle,
  Info,
  Check,
  X,
  ShieldAlert,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Dropzone } from "./Dropzone";
import { formatBytes } from "@/lib/utils";
import { extractTextFromPage } from "@/lib/pdf-text-editor/text-extractor";
import { exciseAndReplaceContentStreamText } from "@/lib/pdf-text-editor/stream-editor";
import { calculateTextOverflow } from "@/lib/pdf-text-editor/detector";
import { DetectedTextItem, TextReplacementRequest } from "@/lib/pdf-text-editor/types";

interface TextOverlay {
  id: string;
  page: number;
  text: string;
  x: number;
  y: number;
  fontSize: number;
  color: string;
}

interface ImageStamp {
  id: string;
  page: number;
  dataUrl: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

export function EditPdfTool() {
  const [file, setFile] = useState<File | null>(null);
  const [fileBuffer, setFileBuffer] = useState<ArrayBuffer | null>(null);
  const [totalPages, setTotalPages] = useState<number>(0);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pdfJsDoc, setPdfJsDoc] = useState<any>(null);

  // Mode: "annotate" (V1) or "v2_text" (V2 Existing PDF Text Surgery)
  const [editorMode, setEditorMode] = useState<"annotate" | "v2_text">("v2_text");

  // V1 Tool Mode: 'text' | 'draw' | 'highlight' | 'image'
  const [toolMode, setToolMode] = useState<"text" | "draw" | "highlight" | "image">("text");

  // V1 Tool options
  const [inputText, setInputText] = useState("Sample Text");
  const [fontSize, setFontSize] = useState("20");
  const [textColor, setTextColor] = useState("#000000");
  const [penColor, setPenColor] = useState("#dc2626");
  const [penWidth, setPenWidth] = useState("3");

  // V1 Annotations state
  const [textOverlays, setTextOverlays] = useState<TextOverlay[]>([]);
  const [imageStamps, setImageStamps] = useState<ImageStamp[]>([]);
  const [isDrawing, setIsDrawing] = useState(false);

  // V2 Existing Text Editing state
  const [detectedItems, setDetectedItems] = useState<DetectedTextItem[]>([]);
  const [isExtractingText, setIsExtractingText] = useState<boolean>(false);
  const [isScannedPage, setIsScannedPage] = useState<boolean>(false);
  const [selectedItem, setSelectedItem] = useState<DetectedTextItem | null>(null);
  const [replacementValue, setReplacementValue] = useState<string>("");
  const [replacementColor, setReplacementColor] = useState<string>("#000000");
  const [pendingReplacements, setPendingReplacements] = useState<TextReplacementRequest[]>([]);
  const [fontSubstitutionNotice, setFontSubstitutionNotice] = useState<string | null>(null);

  // Processing state
  const [isProcessing, setIsProcessing] = useState(false);
  const [statusMessage, setStatusMessage] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [downloadUrl, setDownloadUrl] = useState<string | null>(null);
  const [downloadFileName, setDownloadFileName] = useState("");

  // Canvas refs
  const pdfCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  // Stored drawing data per page: Record<pageNumber, ImageData>
  const pageDrawings = useRef<Map<number, ImageData>>(new Map());

  // Load PDF file
  const handleFileSelected = async (files: File[]) => {
    if (files.length === 0) return;
    const selected = files[0];
    setErrorMessage(null);
    setDownloadUrl(null);
    setTextOverlays([]);
    setImageStamps([]);
    setPendingReplacements([]);
    setSelectedItem(null);
    pageDrawings.current.clear();

    try {
      const buffer = await selected.arrayBuffer();
      setFileBuffer(buffer);
      const doc = await PDFDocument.load(buffer, { ignoreEncryption: true });
      setFile(selected);
      setTotalPages(doc.getPageCount());
      setCurrentPage(1);

      // Load PDF.js for visual rendering
      const pdfjsLib = await import("pdfjs-dist");
      pdfjsLib.GlobalWorkerOptions.workerSrc = `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/${pdfjsLib.version}/pdf.worker.min.js`;

      const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(buffer.slice(0)) });
      const loadedPdf = await loadingTask.promise;
      setPdfJsDoc(loadedPdf);
    } catch {
      setErrorMessage(
        `Failed to parse "${selected.name}". The document might be corrupted or encrypted.`
      );
    }
  };

  // Render current page onto canvas & extract text
  useEffect(() => {
    if (!pdfJsDoc || !pdfCanvasRef.current || !drawCanvasRef.current) return;

    let isMounted = true;
    setIsExtractingText(true);

    pdfJsDoc.getPage(currentPage).then(async (page: any) => {
      if (!isMounted) return;

      const viewport = page.getViewport({ scale: 1.5 });
      const canvas = pdfCanvasRef.current!;
      const context = canvas.getContext("2d")!;
      canvas.width = viewport.width;
      canvas.height = viewport.height;

      // Match draw canvas size
      const dCanvas = drawCanvasRef.current!;
      dCanvas.width = viewport.width;
      dCanvas.height = viewport.height;
      const dCtx = dCanvas.getContext("2d")!;

      // Restore drawing data for this page if available
      const savedData = pageDrawings.current.get(currentPage);
      if (savedData) {
        dCtx.putImageData(savedData, 0, 0);
      } else {
        dCtx.clearRect(0, 0, dCanvas.width, dCanvas.height);
      }

      const renderContext = {
        canvasContext: context,
        viewport: viewport,
      };
      await page.render(renderContext).promise;

      // Extract existing vector text items
      try {
        const { items, isScanned } = await extractTextFromPage(page, viewport);
        if (isMounted) {
          setDetectedItems(items);
          setIsScannedPage(isScanned);
          setIsExtractingText(false);
        }
      } catch {
        if (isMounted) {
          setDetectedItems([]);
          setIsScannedPage(false);
          setIsExtractingText(false);
        }
      }
    });

    return () => {
      isMounted = false;
    };
  }, [pdfJsDoc, currentPage]);

  // Save drawing canvas to memory
  const saveCurrentDrawing = () => {
    if (!drawCanvasRef.current) return;
    const ctx = drawCanvasRef.current.getContext("2d");
    if (ctx) {
      const imgData = ctx.getImageData(0, 0, drawCanvasRef.current.width, drawCanvasRef.current.height);
      pageDrawings.current.set(currentPage, imgData);
    }
  };

  const handlePageChange = (newPage: number) => {
    if (newPage < 1 || newPage > totalPages) return;
    saveCurrentDrawing();
    setSelectedItem(null);
    setCurrentPage(newPage);
  };

  // Live overflow calculation for inspector
  const liveOverflow = useMemo(() => {
    if (!selectedItem || !replacementValue) return null;
    return calculateTextOverflow(
      selectedItem.width,
      selectedItem.text,
      replacementValue,
      selectedItem.fontSize
    );
  }, [selectedItem, replacementValue]);

  // Handle clicking an existing text bounding box in V2 mode
  const handleSelectTextItem = (item: DetectedTextItem) => {
    setSelectedItem(item);
    // If there is already a pending replacement for this item, pre-fill it
    const existing = pendingReplacements.find(
      (r) => r.page === item.page && r.targetText === item.text
    );
    if (existing) {
      setReplacementValue(existing.replacementText);
      setReplacementColor(existing.textColor || "#000000");
    } else {
      setReplacementValue(item.text);
      setReplacementColor("#000000");
    }
  };

  // Queue a text replacement edit
  const handleQueueReplacement = () => {
    if (!selectedItem || !pdfCanvasRef.current || !fileBuffer) return;

    // Calculate PDF coordinates (origin at bottom-left)
    const canvas = pdfCanvasRef.current;
    // Scale from canvas dimensions to original PDF dimensions
    // PDF page size can be inferred from viewport ratio or standard dimensions
    const scale = 1.5; // matching page.getViewport({ scale: 1.5 })
    const pdfX = selectedItem.x / scale;
    const pdfY = (canvas.height - (selectedItem.y + selectedItem.height)) / scale;

    const newReq: TextReplacementRequest = {
      id: selectedItem.id,
      page: currentPage,
      targetText: selectedItem.text,
      replacementText: replacementValue,
      textColor: replacementColor,
      x: Math.max(0, Math.round(pdfX)),
      y: Math.max(0, Math.round(pdfY)),
      fontSize: selectedItem.fontSize,
      originalWidth: Math.round(selectedItem.width / scale),
    };

    setPendingReplacements((prev) => [
      ...prev.filter((r) => !(r.page === currentPage && r.targetText === selectedItem.text)),
      newReq,
    ]);

    setSelectedItem(null);
  };

  // Redact and permanently excise text from content stream (Rule 6)
  const handleRedactItem = () => {
    if (!selectedItem || !pdfCanvasRef.current || !fileBuffer) return;

    const canvas = pdfCanvasRef.current;
    const scale = 1.5;
    const pdfX = selectedItem.x / scale;
    const pdfY = (canvas.height - (selectedItem.y + selectedItem.height)) / scale;

    const redactReq: TextReplacementRequest = {
      id: selectedItem.id,
      page: currentPage,
      targetText: selectedItem.text,
      replacementText: "", // Empty string guarantees zero replacement glyphs are injected
      textColor: "#000000",
      x: Math.max(0, Math.round(pdfX)),
      y: Math.max(0, Math.round(pdfY)),
      fontSize: selectedItem.fontSize,
      originalWidth: Math.round(selectedItem.width / scale),
    };

    setPendingReplacements((prev) => [
      ...prev.filter((r) => !(r.page === currentPage && r.targetText === selectedItem.text)),
      redactReq,
    ]);

    setSelectedItem(null);
  };

  // Cancel / Delete queued replacement
  const handleRemoveReplacement = (idOrTarget: string, pageNum: number) => {
    setPendingReplacements((prev) =>
      prev.filter((r) => !(r.page === pageNum && (r.id === idOrTarget || r.targetText === idOrTarget)))
    );
  };

  // Handle Canvas Click to place text (V1 annotate mode)
  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (editorMode !== "annotate" || toolMode !== "text") return;

    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    const newOverlay: TextOverlay = {
      id: `txt_${Date.now()}_${Math.random()}`,
      page: currentPage,
      text: inputText,
      x: Math.round(x),
      y: Math.round(y),
      fontSize: parseInt(fontSize, 10) || 18,
      color: textColor,
    };

    setTextOverlays((prev) => [...prev, newOverlay]);
  };

  // Freehand drawing handlers (V1 annotate mode)
  const startDrawing = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (editorMode !== "annotate") return;
    if (toolMode !== "draw" && toolMode !== "highlight") return;
    setIsDrawing(true);

    const canvas = drawCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    ctx.beginPath();
    ctx.moveTo(x, y);

    if (toolMode === "highlight") {
      ctx.strokeStyle = "rgba(250, 204, 21, 0.4)";
      ctx.lineWidth = 18;
      ctx.lineCap = "square";
    } else {
      ctx.strokeStyle = penColor;
      ctx.lineWidth = parseInt(penWidth, 10) || 3;
      ctx.lineCap = "round";
    }
  };

  const draw = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!isDrawing || editorMode !== "annotate") return;
    const canvas = drawCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    ctx.lineTo(x, y);
    ctx.stroke();
  };

  const stopDrawing = () => {
    if (isDrawing) {
      setIsDrawing(false);
      saveCurrentDrawing();
    }
  };

  // Handle image stamp upload
  const handleImageStampUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const uploadedFile = e.target.files?.[0];
    if (!uploadedFile) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const dataUrl = event.target?.result as string;
      const stamp: ImageStamp = {
        id: `img_${Date.now()}`,
        page: currentPage,
        dataUrl,
        x: 50,
        y: 50,
        width: 150,
        height: 80,
      };
      setImageStamps((prev) => [...prev, stamp]);
    };
    reader.readAsDataURL(uploadedFile);
  };

  // Clear current page annotations
  const handleClearPage = () => {
    setTextOverlays((prev) => prev.filter((t) => t.page !== currentPage));
    setImageStamps((prev) => prev.filter((i) => i.page !== currentPage));
    setPendingReplacements((prev) => prev.filter((r) => r.page !== currentPage));
    setSelectedItem(null);
    if (drawCanvasRef.current) {
      const ctx = drawCanvasRef.current.getContext("2d");
      if (ctx) ctx.clearRect(0, 0, drawCanvasRef.current.width, drawCanvasRef.current.height);
      pageDrawings.current.delete(currentPage);
    }
  };

  // Save & Export modified PDF using V2 Content Stream Surgery + V1 Overlays
  const handleExportPdf = async () => {
    if (!file || !fileBuffer) return;
    saveCurrentDrawing();

    setIsProcessing(true);
    setStatusMessage("Executing content stream surgery and embedding modifications...");
    setFontSubstitutionNotice(null);

    try {
      let activeBuffer = fileBuffer;

      // Stage 1: V2 Content Stream Surgery for pending text replacements
      if (pendingReplacements.length > 0) {
        setStatusMessage("Excising target text operators and injecting replacement glyphs...");
        const surgeryResult = await exciseAndReplaceContentStreamText(
          activeBuffer,
          pendingReplacements
        );
        activeBuffer = surgeryResult.modifiedBytes.buffer as ArrayBuffer;

        // Verify font substitutions
        const fontSubstituted = surgeryResult.results.some((r) => r.fontSubstituted);
        if (fontSubstituted) {
          setFontSubstitutionNotice(
            "Original document fonts were preserved for unmodified content. Replacement text was injected using Helvetica-Bold fallback font per licensing constraints."
          );
        }
      }

      // Stage 2: Embed any V1 freehand drawings, stamps, or text overlays
      const hasV1Modifications =
        textOverlays.length > 0 || imageStamps.length > 0 || pageDrawings.current.size > 0;

      let finalPdfBytes: Uint8Array;

      if (hasV1Modifications) {
        setStatusMessage("Embedding graphical overlays and drawings...");
        const pdfDoc = await PDFDocument.load(activeBuffer);
        const font = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
        const pages = pdfDoc.getPages();

        for (let pageIdx = 0; pageIdx < pages.length; pageIdx++) {
          const pageNum = pageIdx + 1;
          const page = pages[pageIdx];
          const { width, height } = page.getSize();

          // 1. Text overlays
          const pageTexts = textOverlays.filter((t) => t.page === pageNum);
          for (const t of pageTexts) {
            const scaleX = width / (pdfCanvasRef.current?.width || width);
            const scaleY = height / (pdfCanvasRef.current?.height || height);
            const pdfX = t.x * scaleX;
            const pdfY = height - t.y * scaleY - t.fontSize;

            let r = 0, g = 0, b = 0;
            if (t.color.startsWith("#") && t.color.length === 7) {
              r = parseInt(t.color.substring(1, 3), 16) / 255;
              g = parseInt(t.color.substring(3, 5), 16) / 255;
              b = parseInt(t.color.substring(5, 7), 16) / 255;
            }

            page.drawText(t.text, {
              x: Math.max(0, pdfX),
              y: Math.max(0, pdfY),
              size: t.fontSize * (scaleX || 1),
              font,
              color: rgb(r, g, b),
            });
          }

          // 2. Freehand drawings
          const savedImg = pageDrawings.current.get(pageNum);
          if (savedImg && drawCanvasRef.current) {
            const offCanvas = document.createElement("canvas");
            offCanvas.width = savedImg.width;
            offCanvas.height = savedImg.height;
            const offCtx = offCanvas.getContext("2d");
            if (offCtx) {
              offCtx.putImageData(savedImg, 0, 0);
              const pngDataUrl = offCanvas.toDataURL("image/png");
              const pngImageBytes = await (await fetch(pngDataUrl)).arrayBuffer();
              const embeddedPng = await pdfDoc.embedPng(pngImageBytes);

              page.drawImage(embeddedPng, {
                x: 0,
                y: 0,
                width: width,
                height: height,
              });
            }
          }

          // 3. Image stamps
          const pageImages = imageStamps.filter((img) => img.page === pageNum);
          for (const img of pageImages) {
            const scaleX = width / (pdfCanvasRef.current?.width || width);
            const scaleY = height / (pdfCanvasRef.current?.height || height);

            const imageBytes = await (await fetch(img.dataUrl)).arrayBuffer();
            const embeddedImg = await pdfDoc.embedPng(imageBytes).catch(() => pdfDoc.embedJpg(imageBytes));

            const pdfX = img.x * scaleX;
            const pdfY = height - (img.y + img.height) * scaleY;

            page.drawImage(embeddedImg, {
              x: Math.max(0, pdfX),
              y: Math.max(0, pdfY),
              width: img.width * scaleX,
              height: img.height * scaleY,
            });
          }
        }

        finalPdfBytes = await pdfDoc.save();
      } else {
        finalPdfBytes = new Uint8Array(activeBuffer);
      }

      const blob = new Blob([finalPdfBytes.buffer as ArrayBuffer], { type: "application/pdf" });
      const url = URL.createObjectURL(blob);

      const baseName = file.name.replace(/\.[^/.]+$/, "");
      setDownloadUrl(url);
      setDownloadFileName(`edited_${baseName}.pdf`);
      setStatusMessage("PDF edited and ready for download!");
    } catch (err: any) {
      setErrorMessage(err.message || "Failed to process and embed changes into PDF.");
    } finally {
      setIsProcessing(false);
    }
  };

  const currentPageTexts = textOverlays.filter((t) => t.page === currentPage);
  const currentPageImages = imageStamps.filter((i) => i.page === currentPage);
  const currentPageReplacements = pendingReplacements.filter((r) => r.page === currentPage);

  return (
    <div className="flex flex-col gap-8 w-full max-w-5xl mx-auto">
      {/* Step 1: Upload */}
      {!file && (
        <Dropzone
          onFilesSelected={handleFileSelected}
          accept="application/pdf"
          maxFiles={1}
          maxSizeMB={50}
        />
      )}

      {/* Step 2: Editor Interface */}
      {file && (
        <div className="flex flex-col gap-6">
          {/* Action Toolbar */}
          <Card className="border shadow-sm">
            <CardHeader className="py-3 px-4 border-b flex flex-row items-center justify-between">
              <div className="flex items-center gap-3">
                <FileText className="size-5 text-primary" />
                <div>
                  <h3 className="font-semibold text-sm text-foreground">{file.name}</h3>
                  <p className="text-xs text-muted-foreground">
                    {formatBytes(file.size)} • {totalPages} {totalPages === 1 ? "page" : "pages"}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => handlePageChange(currentPage - 1)}
                  disabled={currentPage <= 1}
                >
                  <ChevronLeft className="size-4" />
                </Button>
                <span className="text-xs font-medium px-2">
                  Page {currentPage} of {totalPages}
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => handlePageChange(currentPage + 1)}
                  disabled={currentPage >= totalPages}
                >
                  <ChevronRight className="size-4" />
                </Button>
              </div>
            </CardHeader>

            <CardContent className="py-3 px-4 flex flex-col gap-3">
              {/* Primary Engine Mode Switcher */}
              <div className="flex items-center justify-between flex-wrap gap-3">
                <div className="flex items-center gap-1.5 bg-muted p-1 rounded-lg border">
                  <Button
                    variant={editorMode === "v2_text" ? "default" : "ghost"}
                    size="sm"
                    onClick={() => {
                      setEditorMode("v2_text");
                      setSelectedItem(null);
                    }}
                    className="h-8 gap-1.5 text-xs font-medium"
                  >
                    <Edit3 className="size-3.5" /> Edit Existing Text (V2 Engine)
                  </Button>
                  <Button
                    variant={editorMode === "annotate" ? "default" : "ghost"}
                    size="sm"
                    onClick={() => {
                      setEditorMode("annotate");
                      setSelectedItem(null);
                    }}
                    className="h-8 gap-1.5 text-xs font-medium"
                  >
                    <Layers className="size-3.5" /> Annotate & Mark (V1)
                  </Button>
                </div>

                <div className="flex items-center gap-2">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={handleClearPage}
                    className="h-8 text-xs text-destructive hover:text-destructive/90"
                  >
                    <Eraser className="size-3.5 mr-1" /> Clear Page
                  </Button>

                  <Button
                    size="sm"
                    onClick={handleExportPdf}
                    disabled={isProcessing}
                    className="h-8 gap-1.5 bg-primary"
                  >
                    {isProcessing ? (
                      <Loader2 className="size-3.5 animate-spin" />
                    ) : (
                      <Download className="size-3.5" />
                    )}
                    Save & Download PDF
                  </Button>
                </div>
              </div>

              {/* Sub-toolbar for V2 Existing Text Mode */}
              {editorMode === "v2_text" && (
                <div className="flex items-center justify-between gap-3 pt-2 border-t text-xs text-muted-foreground flex-wrap">
                  <div className="flex items-center gap-2">
                    <Sparkles className="size-3.5 text-primary" />
                    <span>
                      {isExtractingText
                        ? "Analyzing content stream text operators..."
                        : `Detected ${detectedItems.length} editable text elements on Page ${currentPage}. Click any text block to replace it.`}
                    </span>
                  </div>

                  {pendingReplacements.length > 0 && (
                    <Badge variant="outline" className="text-xs bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/30">
                      {pendingReplacements.length} {pendingReplacements.length === 1 ? "replacement" : "replacements"} queued
                    </Badge>
                  )}
                </div>
              )}

              {/* Sub-toolbar for V1 Annotate Mode */}
              {editorMode === "annotate" && (
                <div className="flex items-center justify-between gap-4 pt-2 border-t flex-wrap">
                  <div className="flex items-center gap-1.5 bg-muted/40 p-1 rounded-lg border">
                    <Button
                      variant={toolMode === "text" ? "secondary" : "ghost"}
                      size="sm"
                      onClick={() => setToolMode("text")}
                      className="h-7 text-xs gap-1.5"
                    >
                      <Type className="size-3.5" /> Text
                    </Button>
                    <Button
                      variant={toolMode === "draw" ? "secondary" : "ghost"}
                      size="sm"
                      onClick={() => setToolMode("draw")}
                      className="h-7 text-xs gap-1.5"
                    >
                      <PenTool className="size-3.5" /> Pen
                    </Button>
                    <Button
                      variant={toolMode === "highlight" ? "secondary" : "ghost"}
                      size="sm"
                      onClick={() => setToolMode("highlight")}
                      className="h-7 text-xs gap-1.5"
                    >
                      <Highlighter className="size-3.5" /> Highlight
                    </Button>
                    <label className="cursor-pointer">
                      <Button
                        variant={toolMode === "image" ? "secondary" : "ghost"}
                        size="sm"
                        className="h-7 text-xs gap-1.5"
                        asChild
                      >
                        <span>
                          <ImageIcon className="size-3.5" /> Stamp
                        </span>
                      </Button>
                      <input
                        type="file"
                        accept="image/png,image/jpeg"
                        className="hidden"
                        onChange={handleImageStampUpload}
                      />
                    </label>
                  </div>

                  {/* V1 Tool parameters */}
                  <div className="flex items-center gap-2">
                    {toolMode === "text" && (
                      <div className="flex items-center gap-2">
                        <Input
                          className="h-7 w-40 text-xs"
                          value={inputText}
                          onChange={(e) => setInputText(e.target.value)}
                          placeholder="Overlay text"
                        />
                        <Input
                          type="color"
                          className="h-7 w-8 p-0.5 cursor-pointer"
                          value={textColor}
                          onChange={(e) => setTextColor(e.target.value)}
                        />
                      </div>
                    )}

                    {toolMode === "draw" && (
                      <div className="flex items-center gap-2">
                        <Input
                          type="color"
                          className="h-7 w-8 p-0.5 cursor-pointer"
                          value={penColor}
                          onChange={(e) => setPenColor(e.target.value)}
                        />
                        <select
                          className="h-7 rounded border px-2 text-xs bg-background"
                          value={penWidth}
                          onChange={(e) => setPenWidth(e.target.value)}
                        >
                          <option value="2">Thin (2px)</option>
                          <option value="4">Medium (4px)</option>
                          <option value="8">Thick (8px)</option>
                        </select>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Scanned Document Detection Warning (Rule 5 Compliance) */}
          {editorMode === "v2_text" && isScannedPage && !isExtractingText && (
            <Alert className="border-amber-500/40 bg-amber-500/10 text-amber-900 dark:text-amber-200">
              <AlertTriangle className="size-4 text-amber-600 dark:text-amber-400" />
              <AlertDescription className="text-xs">
                <strong>Scanned Document Detected:</strong> This page contains no extractable vector text items.
                Scanned documents consist of raster images and require Optical Character Recognition (OCR) before text can be edited directly.
              </AlertDescription>
            </Alert>
          )}

          {/* Font Substitution Transparency Notification (Rule 4 Compliance) */}
          {fontSubstitutionNotice && (
            <Alert className="border-blue-500/30 bg-blue-500/10 text-blue-900 dark:text-blue-200">
              <Info className="size-4 text-blue-600 dark:text-blue-400" />
              <AlertDescription className="text-xs">{fontSubstitutionNotice}</AlertDescription>
            </Alert>
          )}

          {errorMessage && (
            <Alert variant="destructive">
              <AlertCircle className="size-4" />
              <AlertDescription className="text-xs">{errorMessage}</AlertDescription>
            </Alert>
          )}

          {/* V2 Existing Text Inspector Drawer / Panel */}
          {selectedItem && (
            <Card className="border border-primary/40 shadow-sm bg-muted/20 animate-in fade-in slide-in-from-top-2">
              <CardHeader className="py-2.5 px-4 border-b flex flex-row items-center justify-between">
                <div className="flex items-center gap-2">
                  <Edit3 className="size-4 text-primary" />
                  <CardTitle className="text-xs font-semibold">Content Stream Text Editor</CardTitle>
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setSelectedItem(null)}
                  className="h-6 w-6 p-0"
                >
                  <X className="size-3.5" />
                </Button>
              </CardHeader>
              <CardContent className="py-3 px-4 flex flex-col gap-3">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {/* Original Text Metadata */}
                  <div className="flex flex-col gap-1.5 bg-background p-2.5 rounded-lg border">
                    <span className="text-[11px] font-medium text-muted-foreground">Original Content Stream Text:</span>
                    <p className="text-xs font-mono bg-muted/40 p-2 rounded text-foreground break-all">
                      &quot;{selectedItem.text}&quot;
                    </p>
                    <div className="flex items-center gap-2 text-[11px] text-muted-foreground pt-1">
                      <span>Font: <strong>{selectedItem.fontName}</strong></span>
                      <span>•</span>
                      <span>Size: <strong>{selectedItem.fontSize}pt</strong></span>
                      {selectedItem.isBold && <Badge variant="outline" className="text-[10px] py-0">Bold</Badge>}
                    </div>
                  </div>

                  {/* Replacement Text Input & Overflow Analysis */}
                  <div className="flex flex-col gap-2">
                    <Label className="text-[11px] font-medium">Replacement Text:</Label>
                    <div className="flex items-center gap-2">
                      <Input
                        className="h-8 text-xs font-mono"
                        value={replacementValue}
                        onChange={(e) => setReplacementValue(e.target.value)}
                        placeholder="Enter replacement string"
                      />
                      <Input
                        type="color"
                        className="h-8 w-10 p-0.5 cursor-pointer shrink-0"
                        value={replacementColor}
                        onChange={(e) => setReplacementColor(e.target.value)}
                      />
                    </div>

                    {/* Layout Overflow Indicator */}
                    {liveOverflow && (
                      <div className="pt-1">
                        {liveOverflow.overflowDetected ? (
                          <div className="flex items-center gap-1.5 text-xs text-amber-600 dark:text-amber-400 bg-amber-500/10 p-1.5 rounded border border-amber-500/30">
                            <AlertTriangle className="size-3.5 shrink-0" />
                            <span>
                              Text overflows width! Auto-scaling font size to{" "}
                              <strong>{liveOverflow.adjustedFontSize}pt</strong> (
                              {Math.round(liveOverflow.scaleFactor * 100)}% of original)
                            </span>
                          </div>
                        ) : (
                          <div className="flex items-center gap-1.5 text-xs text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 p-1.5 rounded border border-emerald-500/30">
                            <Check className="size-3.5 shrink-0" />
                            <span>Fits within original layout boundary ({selectedItem.width}pt)</span>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                {/* Action Buttons */}
                <div className="flex items-center justify-between gap-2 pt-1 border-t">
                  <Button
                    variant="destructive"
                    size="sm"
                    onClick={handleRedactItem}
                    className="h-7 text-xs gap-1.5"
                    title="Permanently excise text from content stream with zero byte residual (Rule 6)"
                  >
                    <ShieldAlert className="size-3.5" /> Redact & Excise
                  </Button>

                  <div className="flex items-center gap-2">
                    <Button variant="outline" size="sm" onClick={() => setSelectedItem(null)} className="h-7 text-xs">
                      Cancel
                    </Button>
                    <Button size="sm" onClick={handleQueueReplacement} className="h-7 text-xs gap-1.5">
                      <Check className="size-3.5" /> Queue Replacement
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          )}

          {/* Queued Replacements summary for current document */}
          {pendingReplacements.length > 0 && (
            <div className="flex flex-col gap-2 bg-muted/20 p-3 rounded-lg border">
              <div className="flex items-center justify-between text-xs font-medium">
                <span className="flex items-center gap-1.5">
                  <Sparkles className="size-3.5 text-primary" />
                  Queued Content Stream Replacements ({pendingReplacements.length})
                </span>
                <span className="text-[11px] text-muted-foreground">
                  Original text operators will be excised without white-out overlays
                </span>
              </div>
              <div className="flex flex-wrap gap-2">
                {pendingReplacements.map((req, idx) => (
                  <Badge
                    key={idx}
                    variant="outline"
                    className={`flex items-center gap-2 py-1 px-2.5 bg-background text-xs ${
                      req.replacementText === ""
                        ? "border-destructive/40 text-destructive bg-destructive/5"
                        : "border-primary/30"
                    }`}
                  >
                    <span>Pg {req.page}:</span>
                    <span className="font-mono line-through text-muted-foreground">&quot;{req.targetText}&quot;</span>
                    <span>➔</span>
                    {req.replacementText === "" ? (
                      <span className="font-semibold text-destructive flex items-center gap-1">
                        <ShieldAlert className="size-3" /> [REDACTED / EXCISED]
                      </span>
                    ) : (
                      <span className="font-mono text-primary font-semibold">&quot;{req.replacementText}&quot;</span>
                    )}
                    <button
                      onClick={() => handleRemoveReplacement(req.id || req.targetText, req.page)}
                      className="text-muted-foreground hover:text-destructive transition-colors ml-1"
                    >
                      <Trash2 className="size-3" />
                    </button>
                  </Badge>
                ))}
              </div>
            </div>
          )}

          {/* Interactive Document Viewport */}
          <div className="flex justify-center bg-muted/30 p-4 rounded-xl border overflow-auto">
            <div
              ref={containerRef}
              className="relative shadow-md border bg-white select-none"
              style={{
                cursor:
                  editorMode === "v2_text"
                    ? "pointer"
                    : toolMode === "text"
                    ? "text"
                    : "crosshair",
              }}
            >
              {/* PDF Background Canvas */}
              <canvas ref={pdfCanvasRef} className="block" />

              {/* V1 Drawing & Highlight Overlay Canvas */}
              <canvas
                ref={drawCanvasRef}
                className="absolute inset-0 z-10"
                onClick={handleCanvasClick}
                onMouseDown={startDrawing}
                onMouseMove={draw}
                onMouseUp={stopDrawing}
                onMouseLeave={stopDrawing}
              />

              {/* V2 Existing Text Bounding Boxes */}
              {editorMode === "v2_text" &&
                detectedItems.map((item) => {
                  const queuedReq = currentPageReplacements.find(
                    (r) => r.targetText === item.text
                  );
                  const isQueued = !!queuedReq;
                  const isRedacted = queuedReq?.replacementText === "";
                  const isSelected = selectedItem?.id === item.id;

                  return (
                    <div
                      key={item.id}
                      onClick={() => handleSelectTextItem(item)}
                      title={`Click to edit: "${item.text}" (${item.fontName})`}
                      className={`absolute z-20 cursor-pointer rounded-sm border transition-all duration-150 ${
                        isSelected
                          ? "ring-2 ring-primary bg-primary/20 border-primary"
                          : isRedacted
                          ? "bg-destructive/20 border-destructive ring-1 ring-destructive"
                          : isQueued
                          ? "bg-emerald-500/25 border-emerald-500 ring-1 ring-emerald-500"
                          : "border-dashed border-primary/40 hover:border-primary hover:bg-primary/10"
                      }`}
                      style={{
                        left: `${item.x}px`,
                        top: `${item.y}px`,
                        width: `${item.width}px`,
                        height: `${item.height}px`,
                      }}
                    >
                      {isQueued && (
                        <span
                          className={`absolute -top-3 -right-2 text-white rounded-full p-0.5 text-[8px] font-bold ${
                            isRedacted ? "bg-destructive" : "bg-emerald-600"
                          }`}
                        >
                          {isRedacted ? "✕" : "✓"}
                        </span>
                      )}
                    </div>
                  );
                })}

              {/* V1 Interactive Text Overlay Badges */}
              {currentPageTexts.map((txt) => (
                <div
                  key={txt.id}
                  className="absolute z-30 px-1 py-0.5 border border-primary/40 bg-white/80 rounded shadow-sm text-xs font-semibold flex items-center gap-1 group"
                  style={{
                    left: `${txt.x}px`,
                    top: `${txt.y}px`,
                    color: txt.color,
                  }}
                >
                  <span>{txt.text}</span>
                  <button
                    onClick={() => setTextOverlays((prev) => prev.filter((t) => t.id !== txt.id))}
                    className="opacity-0 group-hover:opacity-100 hover:text-destructive transition-opacity"
                  >
                    <Trash2 className="size-3" />
                  </button>
                </div>
              ))}

              {/* V1 Image Stamps */}
              {currentPageImages.map((img) => (
                <div
                  key={img.id}
                  className="absolute z-30 border border-primary/30 p-0.5 rounded shadow-sm bg-white/40 group"
                  style={{
                    left: `${img.x}px`,
                    top: `${img.y}px`,
                    width: `${img.width}px`,
                    height: `${img.height}px`,
                  }}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={img.dataUrl} alt="Stamp" className="w-full h-full object-contain" />
                  <button
                    onClick={() => setImageStamps((prev) => prev.filter((i) => i.id !== img.id))}
                    className="absolute -top-2 -right-2 bg-destructive text-white rounded-full p-0.5 opacity-0 group-hover:opacity-100 transition-opacity"
                  >
                    <Trash2 className="size-3" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Download Dialog upon completion */}
          {downloadUrl && (
            <Card className="border-success/30 bg-success/5 shadow-sm">
              <CardContent className="py-6 flex flex-col sm:flex-row items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <CheckCircle2 className="size-6 text-success" />
                  <div>
                    <h4 className="font-semibold text-foreground text-sm">PDF Edited Successfully!</h4>
                    <p className="text-xs text-muted-foreground">{statusMessage}</p>
                  </div>
                </div>
                <Button size="sm" className="bg-success hover:bg-success/90" asChild>
                  <a href={downloadUrl} download={downloadFileName}>
                    <Download className="mr-1.5 size-4" /> Download Edited PDF
                  </a>
                </Button>
              </CardContent>
            </Card>
          )}
        </div>
      )}
    </div>
  );
}