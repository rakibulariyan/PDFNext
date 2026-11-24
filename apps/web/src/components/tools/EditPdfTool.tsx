"use client";

import React, { useState, useRef, useEffect, useMemo, useCallback } from "react";
import { PDFDocument, StandardFonts, rgb, degrees } from "pdf-lib";
import {
  FileText,
  Download,
  Loader2,
  CheckCircle2,
  AlertCircle,
  X,
  Info,
  ExternalLink,
  ShieldAlert,
  Sparkles,
  RotateCw,
  RotateCcw,
  Copy,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Dropzone } from "./Dropzone";
import { formatBytes } from "@/lib/utils";

// Sub-components
import { EditorTopToolbar } from "../editor/EditorTopToolbar";
import { ContextualTextToolbar } from "../editor/ContextualTextToolbar";
import { SignatureModal } from "../editor/SignatureModal";
import { WorkspaceControls } from "../editor/WorkspaceControls";
import { ScannedDocumentBanner } from "../editor/ScannedDocumentBanner";
import { DocumentReadyScreen } from "../editor/DocumentReadyScreen";
import { ProcessingScreen } from "../editor/ProcessingScreen";

// Core editing engines
import { extractTextFromPage } from "@/lib/pdf-text-editor/text-extractor";
import { exciseAndReplaceContentStreamText } from "@/lib/pdf-text-editor/stream-editor";
import { calculateTextOverflow, checkTextExpansion } from "@/lib/pdf-text-editor/detector";
import {
  DetectedTextItem,
  TextReplacementRequest,
  EditorTool,
  AnyEditorAnnotation,
  TextAnnotation,
  LinkAnnotation,
  FormAnnotation,
  ImageStampAnnotation,
  SignatureAnnotation,
  WhiteoutAnnotation,
  ShapeAnnotation,
  HighlightAnnotation,
  FreehandAnnotation,
  DrawingPoint,
} from "@/lib/pdf-text-editor/types";
import {
  sampleCanvasBackground,
  getCaretIndexAtOffset,
  getWordRangeAt,
} from "@/lib/pdf-text-editor/inline-editor-utils";

interface HistorySnapshot {
  annotations: AnyEditorAnnotation[];
  replacements: TextReplacementRequest[];
}

export function EditPdfTool() {
  const [file, setFile] = useState<File | null>(null);
  const [fileBuffer, setFileBuffer] = useState<ArrayBuffer | null>(null);
  const [totalPages, setTotalPages] = useState<number>(0);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pdfJsDoc, setPdfJsDoc] = useState<any>(null);
  const [scale, setScale] = useState<number>(1.25);

  // Active Tool
  const [activeTool, setActiveTool] = useState<EditorTool>("select");

  // Existing PDF Text Items detected on current page
  const [detectedItems, setDetectedItems] = useState<DetectedTextItem[]>([]);
  const [isExtractingText, setIsExtractingText] = useState<boolean>(false);
  const [isScannedPage, setIsScannedPage] = useState<boolean>(false);

  // Selection & Inline Editing
  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);
  const [inlineEditingId, setInlineEditingId] = useState<string | null>(null);
  const [inlineDraftText, setInlineDraftText] = useState<string>("");

  // Queued Content Stream Replacements
  const [pendingReplacements, setPendingReplacements] = useState<TextReplacementRequest[]>([]);

  // Annotations & User Layers
  const [annotations, setAnnotations] = useState<AnyEditorAnnotation[]>([]);

  // Undo / Redo History Stack
  const [historyPast, setHistoryPast] = useState<HistorySnapshot[]>([]);
  const [historyFuture, setHistoryFuture] = useState<HistorySnapshot[]>([]);

  // Modals & Panels
  const [isSignModalOpen, setIsSignModalOpen] = useState(false);
  const [fontSubstitutionNotice, setFontSubstitutionNotice] = useState<string | null>(null);

  // Freehand Drawing State
  const [isDrawing, setIsDrawing] = useState(false);
  const currentStrokePointsRef = useRef<DrawingPoint[]>([]);

  // Processing & Export State
  const [isProcessing, setIsProcessing] = useState(false);
  const [statusMessage, setStatusMessage] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [downloadUrl, setDownloadUrl] = useState<string | null>(null);
  const [downloadFileName, setDownloadFileName] = useState("");
  const [documentTitle, setDocumentTitle] = useState("");
  const [latestModifiedBuffer, setLatestModifiedBuffer] = useState<ArrayBuffer | null>(null);

  // Synchronized download and draft refs (guarantees single source of truth across async events)
  const downloadUrlRef = useRef<string | null>(null);
  const pendingReplacementsRef = useRef<TextReplacementRequest[]>([]);
  pendingReplacementsRef.current = pendingReplacements;
  const annotationsRef = useRef<AnyEditorAnnotation[]>([]);
  annotationsRef.current = annotations;
  const inlineDraftTextRef = useRef<string>("");
  inlineDraftTextRef.current = inlineDraftText;
  const inlineEditingIdRef = useRef<string | null>(null);
  inlineEditingIdRef.current = inlineEditingId;

  // Cleanup object URLs on unmount
  useEffect(() => {
    return () => {
      if (downloadUrlRef.current) {
        URL.revokeObjectURL(downloadUrlRef.current);
      }
    };
  }, []);

  // DOM Refs
  const pdfCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const inlineInputRef = useRef<HTMLInputElement | null>(null);
  const newTextInputRef = useRef<HTMLInputElement | null>(null);
  const isCancellingRef = useRef(false);

  // Drag, Hover & Movement States (Sejda-Style Positioning)
  const [isMoveMode, setIsMoveMode] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [activeDragId, setActiveDragId] = useState<string | null>(null);
  const [dragDelta, setDragDelta] = useState<{ dx: number; dy: number }>({ dx: 0, dy: 0 });
  const [alignmentGuides, setAlignmentGuides] = useState<{ x: number | null; y: number | null }>({
    x: null,
    y: null,
  });
  const [whiteoutDraft, setWhiteoutDraft] = useState<{
    startX: number;
    startY: number;
    currentX: number;
    currentY: number;
  } | null>(null);
  const dragStartRef = useRef<{
    pointerId: number;
    targetEl?: HTMLElement;
    startX: number;
    startY: number;
    initialX: number;
    initialY: number;
    hasDragged: boolean;
  } | null>(null);
  const activeRenderTaskRef = useRef<any>(null);
  const originalCanvasSnapshotRef = useRef<ImageData | null>(null);

  // Suppress original PDF canvas text for active or committed text items
  const refreshCanvasMasking = useCallback(
    (
      activeEditItem: DetectedTextItem | null,
      replacements: TextReplacementRequest[],
      overrideItems?: DetectedTextItem[]
    ) => {
      const canvas = pdfCanvasRef.current;
      const snapshot = originalCanvasSnapshotRef.current;
      if (!canvas || !snapshot) return;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      // 1. Restore pristine canvas bitmap
      ctx.putImageData(snapshot, 0, 0);

      // 2. Collect all items on current page that need suppression
      const itemsToMask: Array<{ x: number; y: number; width: number; height: number }> = [];

      if (activeEditItem) {
        itemsToMask.push({
          x: activeEditItem.x,
          y: activeEditItem.y,
          width: activeEditItem.width,
          height: activeEditItem.height,
        });
      }

      const availableItems = overrideItems || detectedItems;

      for (const req of replacements) {
        if (req.page !== currentPage) continue;
        const matched = availableItems.find(
          (it) => it.id === req.id || it.text === req.targetText
        );
        if (matched) {
          itemsToMask.push({
            x: matched.x,
            y: matched.y,
            width: Math.max(
              matched.width,
              req.originalWidth ? req.originalWidth * scale : matched.width
            ),
            height: matched.height,
          });
        } else if (req.x !== undefined && req.y !== undefined) {
          const vx = req.x * scale;
          const vy = canvas.height - req.y * scale - (req.fontSize || 14) * scale;
          itemsToMask.push({
            x: Math.max(0, vx),
            y: Math.max(0, vy),
            width: (req.originalWidth ?? 100) * scale,
            height: (req.fontSize ?? 14) * scale * 1.2,
          });
        }
      }

      // 3. Mask each item on the canvas with sampled background color
      for (const item of itemsToMask) {
        const bg = sampleCanvasBackground(
          ctx,
          item.x,
          item.y,
          item.width,
          item.height,
          canvas.width,
          canvas.height
        );
        ctx.fillStyle = bg;
        const padX = 2;
        const padY = 2;
        ctx.fillRect(
          Math.max(0, Math.round(item.x - padX)),
          Math.max(0, Math.round(item.y - padY)),
          Math.min(canvas.width - Math.round(item.x - padX), Math.round(item.width + padX * 2)),
          Math.min(canvas.height - Math.round(item.y - padY), Math.round(item.height + padY * 2))
        );
      }
    },
    [currentPage, detectedItems, scale]
  );

  // Helper to push history
  const pushHistory = useCallback(
    (newAnnotations: AnyEditorAnnotation[], newReplacements: TextReplacementRequest[]) => {
      setHistoryPast((prev) => [
        ...prev,
        { annotations: [...annotations], replacements: [...pendingReplacements] },
      ]);
      setHistoryFuture([]);
      setAnnotations(newAnnotations);
      setPendingReplacements(newReplacements);
    },
    [annotations, pendingReplacements]
  );

  // Undo Handler
  const handleUndo = useCallback(() => {
    if (historyPast.length === 0) return;
    const previous = historyPast[historyPast.length - 1];
    setHistoryFuture((prev) => [
      { annotations: [...annotations], replacements: [...pendingReplacements] },
      ...prev,
    ]);
    setHistoryPast((prev) => prev.slice(0, prev.length - 1));
    setAnnotations(previous.annotations);
    setPendingReplacements(previous.replacements);
    setSelectedItemId(null);
    setInlineEditingId(null);
    refreshCanvasMasking(null, previous.replacements);
  }, [historyPast, annotations, pendingReplacements, refreshCanvasMasking]);

  // Redo Handler
  const handleRedo = useCallback(() => {
    if (historyFuture.length === 0) return;
    const next = historyFuture[0];
    setHistoryPast((prev) => [
      ...prev,
      { annotations: [...annotations], replacements: [...pendingReplacements] },
    ]);
    setHistoryFuture((prev) => prev.slice(1));
    setAnnotations(next.annotations);
    setPendingReplacements(next.replacements);
    setSelectedItemId(null);
    setInlineEditingId(null);
    refreshCanvasMasking(null, next.replacements);
  }, [historyFuture, annotations, pendingReplacements, refreshCanvasMasking]);



  // Load uploaded PDF document
  const handleFileSelected = async (files: File[]) => {
    if (files.length === 0) return;
    const selected = files[0];
    setErrorMessage(null);
    setDownloadUrl(null);
    setAnnotations([]);
    setPendingReplacements([]);
    setSelectedItemId(null);
    setInlineEditingId(null);
    setHistoryPast([]);
    setHistoryFuture([]);

    try {
      const buffer = await selected.arrayBuffer();
      setFileBuffer(buffer);
      setLatestModifiedBuffer(buffer);
      const doc = await PDFDocument.load(buffer, { ignoreEncryption: true });
      setFile(selected);
      const initialTitle = selected.name;
      setDocumentTitle(initialTitle);
      setDownloadFileName(initialTitle.endsWith(".pdf") ? initialTitle : `${initialTitle}.pdf`);
      setTotalPages(doc.getPageCount());
      setCurrentPage(1);

      // Load PDF.js for rendering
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

  // Render active page canvas and extract vector text
  useEffect(() => {
    if (!pdfJsDoc || !pdfCanvasRef.current || !drawCanvasRef.current) return;

    let isMounted = true;
    setIsExtractingText(true);

    if (activeRenderTaskRef.current) {
      try {
        activeRenderTaskRef.current.cancel();
      } catch {}
      activeRenderTaskRef.current = null;
    }

    pdfJsDoc.getPage(currentPage).then(async (page: any) => {
      if (!isMounted) return;

      const viewport = page.getViewport({ scale });
      const canvas = pdfCanvasRef.current;
      if (!canvas) return;
      const context = canvas.getContext("2d");
      if (!context) return;

      canvas.width = viewport.width;
      canvas.height = viewport.height;

      const dCanvas = drawCanvasRef.current;
      if (dCanvas) {
        dCanvas.width = viewport.width;
        dCanvas.height = viewport.height;
        const dCtx = dCanvas.getContext("2d");
        if (dCtx) {
          dCtx.clearRect(0, 0, dCanvas.width, dCanvas.height);
        }
      }

      // Render page canvas with cancellation support
      const renderTask = page.render({ canvasContext: context, viewport });
      activeRenderTaskRef.current = renderTask;

      try {
        await renderTask.promise;
        try {
          originalCanvasSnapshotRef.current = context.getImageData(0, 0, canvas.width, canvas.height);
        } catch (e) {
          console.warn("[EditPdfTool] Could not capture canvas snapshot:", e);
        }
      } catch (err: any) {
        if (err?.name === "RenderingCancelledException") {
          return;
        }
        console.error("[EditPdfTool] Page canvas render error:", err);
      } finally {
        if (activeRenderTaskRef.current === renderTask) {
          activeRenderTaskRef.current = null;
        }
      }

      if (!isMounted) return;

      // Extract text from page with diagnostic error handling
      try {
        const { items, isScanned } = await extractTextFromPage(page, viewport);
        if (isMounted) {
          setDetectedItems(items);
          setIsScannedPage(isScanned);
          setIsExtractingText(false);
          refreshCanvasMasking(null, pendingReplacements, items);
        }
      } catch (err) {
        console.error("[EditPdfTool] Text extraction error:", err);
        if (isMounted) {
          setDetectedItems([]);
          setIsScannedPage(false);
          setIsExtractingText(false);
          setErrorMessage(
            "Text layer extraction encountered an issue. Vector PDF is displayed, but some text blocks may not be editable."
          );
        }
      }
    }).catch((pageErr: any) => {
      console.error("[EditPdfTool] Failed to load page:", pageErr);
      if (isMounted) setIsExtractingText(false);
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
  }, [pdfJsDoc, currentPage, scale]);

  // Active annotations for current page
  const currentPageAnnotations = useMemo(() => {
    return annotations.filter((a) => a.page === currentPage);
  }, [annotations, currentPage]);

  // Selected item lookup (Existing PDF Text)
  const selectedItem = useMemo(() => {
    if (!selectedItemId) return null;
    return detectedItems.find((item) => item.id === selectedItemId) || null;
  }, [selectedItemId, detectedItems]);

  // Selected text annotation lookup (Newly added text object)
  const selectedAnnotation = useMemo(() => {
    if (!selectedItemId) return null;
    return (
      (currentPageAnnotations.find(
        (a) => a.id === selectedItemId && a.type === "text"
      ) as TextAnnotation) || null
    );
  }, [selectedItemId, currentPageAnnotations]);

  // Selected image or signature annotation lookup
  const selectedImage = useMemo(() => {
    if (!selectedItemId) return null;
    return (
      (currentPageAnnotations.find(
        (a) => a.id === selectedItemId && (a.type === "image" || a.type === "signature")
      ) as ImageStampAnnotation | SignatureAnnotation) || null
    );
  }, [selectedItemId, currentPageAnnotations]);

  // Selected whiteout annotation lookup
  const selectedWhiteout = useMemo(() => {
    if (!selectedItemId) return null;
    return (
      (currentPageAnnotations.find(
        (a) => a.id === selectedItemId && a.type === "whiteout"
      ) as WhiteoutAnnotation) || null
    );
  }, [selectedItemId, currentPageAnnotations]);

  // Selected stroke / highlight annotation lookup
  const selectedStroke = useMemo(() => {
    if (!selectedItemId) return null;
    return (
      (currentPageAnnotations.find(
        (a) =>
          a.id === selectedItemId &&
          (a.type === "freehand" ||
            a.type === "highlight" ||
            a.type === "underline" ||
            a.type === "strikeout")
      ) as FreehandAnnotation | HighlightAnnotation) || null
    );
  }, [selectedItemId, currentPageAnnotations]);

  // Unified active text item (Existing or New text for toolbar & interaction)
  const activeTextItem = useMemo(() => {
    if (selectedItem) {
      return {
        id: selectedItem.id,
        isExisting: true,
        x: selectedItem.x,
        y: selectedItem.y,
        height: selectedItem.height,
        fontName: selectedItem.fontName,
        fontDisplayName: selectedItem.fontDisplayName,
        fontSize: selectedItem.fontSize,
        isBold: selectedItem.isBold,
        isItalic: selectedItem.isItalic,
        isUnderline: selectedItem.isUnderline,
        color: selectedItem.color,
      };
    }
    if (selectedAnnotation) {
      return {
        id: selectedAnnotation.id,
        isExisting: false,
        x: selectedAnnotation.x,
        y: selectedAnnotation.y,
        height: Math.round(selectedAnnotation.fontSize * scale * 1.3),
        fontName: selectedAnnotation.fontFamily,
        fontDisplayName: selectedAnnotation.fontFamily.split(",")[0].trim().replace(/['"]/g, ""),
        fontSize: selectedAnnotation.fontSize,
        isBold: selectedAnnotation.isBold,
        isItalic: selectedAnnotation.isItalic,
        isUnderline: selectedAnnotation.isUnderline,
        color: selectedAnnotation.color,
      };
    }
    return null;
  }, [selectedItem, selectedAnnotation, scale]);

  // Replacement lookup for selected item
  const selectedReplacement = useMemo(() => {
    if (!selectedItem) return null;
    return pendingReplacements.find(
      (r) => r.page === selectedItem.page && r.targetText === selectedItem.text
    );
  }, [selectedItem, pendingReplacements]);

  // Live horizontal expansion and collision check
  const currentExpansion = useMemo(() => {
    if (!selectedItem || !inlineDraftText) return null;
    const canvas = pdfCanvasRef.current;
    const pageWidth = canvas ? canvas.width : 800;
    return checkTextExpansion({
      itemX: selectedItem.x,
      itemY: selectedItem.y,
      itemWidth: selectedItem.width,
      itemHeight: selectedItem.height,
      originalText: selectedItem.text,
      replacementText: inlineDraftText,
      fontSize: selectedItem.fontSize,
      pageWidth,
      neighborItems: detectedItems,
      currentId: selectedItem.id,
    });
  }, [selectedItem, inlineDraftText, detectedItems]);

  // Page Navigation
  const handlePageChange = (newPage: number) => {
    if (newPage < 1 || newPage > totalPages) return;
    setSelectedItemId(null);
    setInlineEditingId(null);
    setCurrentPage(newPage);
  };

  // Page Operations (Rotate, Insert Blank, Delete)
  const handleRotatePage = async () => {
    if (!fileBuffer) return;
    try {
      const doc = await PDFDocument.load(fileBuffer);
      const page = doc.getPage(currentPage - 1);
      const currentRot = page.getRotation().angle;
      page.setRotation(degrees((currentRot + 90) % 360));
      const newBytes = await doc.save();
      setFileBuffer(newBytes.buffer as ArrayBuffer);

      // Reload in PDF.js
      const pdfjsLib = await import("pdfjs-dist");
      const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(newBytes) });
      const loadedPdf = await loadingTask.promise;
      setPdfJsDoc(loadedPdf);
    } catch {
      setErrorMessage("Failed to rotate page.");
    }
  };

  const handleInsertBlankPage = async () => {
    if (!fileBuffer) return;
    try {
      const doc = await PDFDocument.load(fileBuffer);
      const current = doc.getPage(currentPage - 1);
      const { width, height } = current.getSize();
      doc.insertPage(currentPage, [width, height]);
      const newBytes = await doc.save();
      setFileBuffer(newBytes.buffer as ArrayBuffer);
      setTotalPages(doc.getPageCount());

      // Reload in PDF.js
      const pdfjsLib = await import("pdfjs-dist");
      const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(newBytes) });
      const loadedPdf = await loadingTask.promise;
      setPdfJsDoc(loadedPdf);
    } catch {
      setErrorMessage("Failed to insert blank page.");
    }
  };

  const handleDeletePage = async () => {
    if (!fileBuffer || totalPages <= 1) return;
    try {
      const doc = await PDFDocument.load(fileBuffer);
      doc.removePage(currentPage - 1);
      const newBytes = await doc.save();
      setFileBuffer(newBytes.buffer as ArrayBuffer);
      setTotalPages(doc.getPageCount());
      const nextPg = Math.min(currentPage, doc.getPageCount());
      setCurrentPage(nextPg);

      // Reload in PDF.js
      const pdfjsLib = await import("pdfjs-dist");
      const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(newBytes) });
      const loadedPdf = await loadingTask.promise;
      setPdfJsDoc(loadedPdf);
    } catch {
      setErrorMessage("Failed to delete page.");
    }
  };

  // Text Selection & Inline Editing Triggers (Word-like inline editing directly on click)
  const handleSelectTextItem = (item: DetectedTextItem, e: React.MouseEvent) => {
    e.stopPropagation();
    setSelectedItemId(item.id);
    const existing = pendingReplacements.find(
      (r) => r.page === item.page && (r.id === item.id || r.targetText === item.text)
    );
    const activeText = existing ? existing.replacementText : item.text;
    setInlineDraftText(activeText);
    setInlineEditingId(item.id);

    // Calculate exact character index from click offset (Word-like character caret placement)
    const rect = e.currentTarget.getBoundingClientRect();
    const clickOffsetX = e.clientX - rect.left;
    const caretIdx = getCaretIndexAtOffset(
      activeText,
      item.fontFamily,
      item.fontSize * scale,
      item.isBold,
      item.isItalic,
      clickOffsetX
    );

    // Suppress original canvas text so only the single editable instance is visible
    refreshCanvasMasking(item, pendingReplacements);

    setTimeout(() => {
      if (inlineInputRef.current) {
        inlineInputRef.current.focus();
        inlineInputRef.current.setSelectionRange(caretIdx, caretIdx);
      }
    }, 20);
  };

  const handleDoubleClickTextItem = (item: DetectedTextItem, e: React.MouseEvent) => {
    e.stopPropagation();
    setSelectedItemId(item.id);
    setInlineEditingId(item.id);
    const existing = pendingReplacements.find(
      (r) => r.page === item.page && (r.id === item.id || r.targetText === item.text)
    );
    const activeText = existing ? existing.replacementText : item.text;
    setInlineDraftText(activeText);

    const rect = e.currentTarget.getBoundingClientRect();
    const clickOffsetX = e.clientX - rect.left;
    const caretIdx = getCaretIndexAtOffset(
      activeText,
      item.fontFamily,
      item.fontSize * scale,
      item.isBold,
      item.isItalic,
      clickOffsetX
    );
    const [wordStart, wordEnd] = getWordRangeAt(activeText, caretIdx);

    refreshCanvasMasking(item, pendingReplacements);

    setTimeout(() => {
      if (inlineInputRef.current) {
        inlineInputRef.current.focus();
        inlineInputRef.current.setSelectionRange(wordStart, wordEnd);
      }
    }, 20);
  };

  // Cancel Inline Editing Change
  const cancelInlineEdit = (item: DetectedTextItem) => {
    isCancellingRef.current = true;
    setInlineEditingId(null);
    const existing = pendingReplacements.find(
      (r) => r.page === item.page && (r.id === item.id || r.targetText === item.text)
    );
    setInlineDraftText(existing ? existing.replacementText : item.text);
    refreshCanvasMasking(null, pendingReplacements);
  };

  // Commit Inline Editing Change
  const commitInlineEdit = (item: DetectedTextItem) => {
    if (!pdfCanvasRef.current || !fileBuffer) {
      setInlineEditingId(null);
      refreshCanvasMasking(null, pendingReplacements);
      return;
    }

    const canvas = pdfCanvasRef.current;
    const pdfX = item.x / scale;
    const pdfY = (canvas.height - (item.y + item.height)) / scale;

    const newWidth = Math.max(
      item.width,
      Math.round(item.width * (inlineDraftText.length / Math.max(item.text.length, 1)))
    );

    const target = item.originalText || item.text;
    const newReq: TextReplacementRequest = {
      id: item.id,
      page: currentPage,
      targetText: target,
      originalParts: item.originalParts || [target],
      replacementText: inlineDraftText,
      fontFamily: item.fontFamily,
      textColor: item.color || "#000000",
      x: Math.max(0, Math.round(pdfX)),
      y: Math.max(0, Math.round(pdfY)),
      fontSize: item.fontSize,
      originalWidth: Math.round(item.width / scale),
      isBold: item.isBold,
      isItalic: item.isItalic,
      isUnderline: item.isUnderline,
    };

    setDetectedItems((prev) =>
      prev.map((it) =>
        it.id === item.id
          ? {
              ...it,
              text: inlineDraftText,
              originalText: target,
              width: newWidth,
              pdfWidth: Math.round(newWidth / scale),
            }
          : it
      )
    );

    const updated = [
      ...pendingReplacements.filter(
        (r) =>
          !(
            r.page === currentPage &&
            (r.id === item.id || r.targetText === target || r.targetText === item.text)
          )
      ),
      newReq,
    ];

    setPendingReplacements(updated);
    pendingReplacementsRef.current = updated;
    pushHistory([...annotations], updated);
    setInlineEditingId(null);
    inlineEditingIdRef.current = null;
    refreshCanvasMasking(null, updated);
  };

  // Commit Movement of Text Object (Sejda-Style Drag & Keyboard Positioning)
  const commitItemMovement = useCallback(
    (item: DetectedTextItem, finalX: number, finalY: number) => {
      if (!pdfCanvasRef.current || !fileBuffer) return;

      const canvas = pdfCanvasRef.current;
      const pdfX = Math.max(0, Math.round(finalX / scale));
      const pdfY = Math.max(0, Math.round((canvas.height - (finalY + item.height)) / scale));

      setDetectedItems((prev) =>
        prev.map((it) =>
          it.id === item.id
            ? {
                ...it,
                x: finalX,
                y: finalY,
                pdfX,
                pdfY,
              }
            : it
        )
      );

      const existingReq = pendingReplacements.find(
        (r) => r.page === currentPage && (r.id === item.id || r.targetText === item.text)
      );

      const targetReplacementText = existingReq ? existingReq.replacementText : item.text;
      const newReq: TextReplacementRequest = {
        id: item.id,
        page: currentPage,
        targetText: item.text,
        originalParts: item.originalParts,
        replacementText: targetReplacementText,
        textColor: existingReq?.textColor || item.color || "#000000",
        x: pdfX,
        y: pdfY,
        fontSize: existingReq?.fontSize || item.fontSize,
        originalWidth: Math.round(item.width / scale),
        isBold: existingReq?.isBold ?? item.isBold,
        isItalic: existingReq?.isItalic ?? item.isItalic,
      };

      const updated = [
        ...pendingReplacements.filter(
          (r) => !(r.page === currentPage && (r.id === item.id || r.targetText === item.text))
        ),
        newReq,
      ];

      setPendingReplacements(updated);
      pendingReplacementsRef.current = updated;
      pushHistory([...annotations], updated);
    },
    [scale, fileBuffer, currentPage, pendingReplacements, annotations, pushHistory]
  );

  // Commit/Cancel editing for newly added text annotations
  const commitAnnotationEdit = (id: string) => {
    const textToCommit = inlineDraftText.trim();
    if (!textToCommit) {
      // Empty text is automatically removed per Phase 2 Step 4 (never export placeholders or empty objects)
      const updated = annotations.filter((a) => a.id !== id);
      annotationsRef.current = updated;
      setAnnotations(updated);
      setSelectedItemId(null);
      setInlineEditingId(null);
      inlineEditingIdRef.current = null;
      setInlineDraftText("");
      return;
    }

    const updated = annotations.map((a) =>
      a.id === id && a.type === "text"
        ? {
            ...a,
            text: textToCommit,
          }
        : a
    );
    annotationsRef.current = updated;
    setAnnotations(updated);
    pushHistory(updated, [...pendingReplacements]);
    setInlineEditingId(null);
    inlineEditingIdRef.current = null;
    setSelectedItemId(id);
  };

  const cancelAnnotationEdit = (id: string) => {
    const existing = annotations.find((a) => a.id === id && a.type === "text") as TextAnnotation | undefined;
    if (!existing || !existing.text || !existing.text.trim()) {
      const updated = annotations.filter((a) => a.id !== id);
      setAnnotations(updated);
      setSelectedItemId(null);
    }
    setInlineEditingId(null);
    setInlineDraftText("");
  };

  const handleSelectAnnotation = (item: TextAnnotation, e: React.MouseEvent) => {
    e.stopPropagation();
    if (inlineEditingId && inlineEditingId !== item.id && inlineEditingId.startsWith("txt_anno_")) {
      commitAnnotationEdit(inlineEditingId);
    }
    setSelectedItemId(item.id);
    setInlineDraftText(item.text);
  };

  const handleDoubleClickAnnotation = (item: TextAnnotation, e: React.MouseEvent) => {
    e.stopPropagation();
    setSelectedItemId(item.id);
    setInlineEditingId(item.id);
    setInlineDraftText(item.text);
    setTimeout(() => {
      newTextInputRef.current?.focus();
      newTextInputRef.current?.select();
    }, 40);
  };

  const handleAnnotationPointerDown = (item: TextAnnotation, e: React.PointerEvent) => {
    if (inlineEditingId === item.id) return;
    if (e.button !== 0) return;

    setSelectedItemId(item.id);
    dragStartRef.current = {
      pointerId: e.pointerId,
      targetEl: e.currentTarget as HTMLElement,
      startX: e.clientX,
      startY: e.clientY,
      initialX: item.x,
      initialY: item.y,
      hasDragged: false,
    };
  };

  const handleAnnotationPointerMove = (item: TextAnnotation, e: React.PointerEvent) => {
    if (!dragStartRef.current || dragStartRef.current.pointerId !== e.pointerId) return;

    const dx = e.clientX - dragStartRef.current.startX;
    const dy = e.clientY - dragStartRef.current.startY;

    if (!dragStartRef.current.hasDragged && Math.hypot(dx, dy) > 3) {
      dragStartRef.current.hasDragged = true;
      setIsDragging(true);
      setActiveDragId(item.id);
      try {
        dragStartRef.current.targetEl?.setPointerCapture(e.pointerId);
      } catch {}
    }

    if (dragStartRef.current.hasDragged) {
      const canvas = pdfCanvasRef.current;
      const canvasWidth = canvas ? canvas.width : 800;
      const canvasHeight = canvas ? canvas.height : 1000;

      let targetX = dragStartRef.current.initialX + dx;
      let targetY = dragStartRef.current.initialY + dy;

      targetX = Math.max(0, Math.min(canvasWidth - 50, targetX));
      targetY = Math.max(0, Math.min(canvasHeight - 20, targetY));

      setDragDelta({
        dx: targetX - dragStartRef.current.initialX,
        dy: targetY - dragStartRef.current.initialY,
      });
    }
  };

  const handleAnnotationPointerUp = (item: TextAnnotation, e: React.PointerEvent) => {
    if (!dragStartRef.current || dragStartRef.current.pointerId !== e.pointerId) return;

    if (dragStartRef.current.hasDragged) {
      try {
        dragStartRef.current.targetEl?.releasePointerCapture(e.pointerId);
      } catch {}
      const finalX = dragStartRef.current.initialX + dragDelta.dx;
      const finalY = dragStartRef.current.initialY + dragDelta.dy;
      const canvas = pdfCanvasRef.current;
      const canvasHeight = canvas ? canvas.height : 1000;
      const pdfX = Math.max(0, Math.round(finalX / scale));
      const pdfY = Math.max(0, Math.round((canvasHeight - finalY) / scale));

      const updated = annotations.map((a) =>
        a.id === item.id && a.type === "text"
          ? {
              ...a,
              x: finalX,
              y: finalY,
              pdfX,
              pdfY,
            }
          : a
      );
      setAnnotations(updated);
      pushHistory(updated, [...pendingReplacements]);
    }

    dragStartRef.current = null;
    setIsDragging(false);
    setActiveDragId(null);
    setDragDelta({ dx: 0, dy: 0 });
  };

  const handleTextPointerDown = (item: DetectedTextItem, e: React.PointerEvent) => {
    if (inlineEditingId === item.id) return;
    if (e.button !== 0) return;

    setSelectedItemId(item.id);
    dragStartRef.current = {
      pointerId: e.pointerId,
      targetEl: e.currentTarget as HTMLElement,
      startX: e.clientX,
      startY: e.clientY,
      initialX: item.x,
      initialY: item.y,
      hasDragged: false,
    };
  };

  const handleTextPointerMove = (item: DetectedTextItem, e: React.PointerEvent) => {
    if (!dragStartRef.current || dragStartRef.current.pointerId !== e.pointerId) return;

    const dx = e.clientX - dragStartRef.current.startX;
    const dy = e.clientY - dragStartRef.current.startY;

    // Start drag and capture pointer ONLY after exceeding the 3px movement threshold
    if (!dragStartRef.current.hasDragged && Math.hypot(dx, dy) > 3) {
      dragStartRef.current.hasDragged = true;
      setIsDragging(true);
      setActiveDragId(item.id);
      try {
        dragStartRef.current.targetEl?.setPointerCapture(e.pointerId);
      } catch {}
    }

    if (dragStartRef.current.hasDragged) {
      const canvas = pdfCanvasRef.current;
      const canvasWidth = canvas ? canvas.width : 800;
      const canvasHeight = canvas ? canvas.height : 1000;

      let targetX = dragStartRef.current.initialX + dx;
      let targetY = dragStartRef.current.initialY + dy;

      targetX = Math.max(0, Math.min(canvasWidth - item.width, targetX));
      targetY = Math.max(0, Math.min(canvasHeight - item.height, targetY));

      let guideX: number | null = null;
      let guideY: number | null = null;

      if (!e.altKey) {
        const centerX = canvasWidth / 2;
        const itemCenterX = targetX + item.width / 2;
        if (Math.abs(itemCenterX - centerX) < 6) {
          targetX = centerX - item.width / 2;
          guideX = centerX;
        }

        for (const neighbor of detectedItems) {
          if (neighbor.id === item.id) continue;
          if (Math.abs(neighbor.x - targetX) < 5) {
            targetX = neighbor.x;
            guideX = neighbor.x;
          }
          if (Math.abs(neighbor.y - targetY) < 5) {
            targetY = neighbor.y;
            guideY = neighbor.y;
          }
        }
      }

      setAlignmentGuides({ x: guideX, y: guideY });
      setDragDelta({
        dx: targetX - dragStartRef.current.initialX,
        dy: targetY - dragStartRef.current.initialY,
      });
    }
  };

  const handleTextPointerUp = (item: DetectedTextItem, e: React.PointerEvent) => {
    if (!dragStartRef.current || dragStartRef.current.pointerId !== e.pointerId) return;

    if (dragStartRef.current.hasDragged) {
      try {
        dragStartRef.current.targetEl?.releasePointerCapture(e.pointerId);
      } catch {}
      const finalX = dragStartRef.current.initialX + dragDelta.dx;
      const finalY = dragStartRef.current.initialY + dragDelta.dy;
      commitItemMovement(item, finalX, finalY);
    }

    dragStartRef.current = null;
    setIsDragging(false);
    setActiveDragId(null);
    setDragDelta({ dx: 0, dy: 0 });
    setAlignmentGuides({ x: null, y: null });
  };

  // Global Keyboard Shortcuts (Undo, Redo, Esc, Delete, Arrow-Key Move)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const isInput =
        document.activeElement?.tagName === "INPUT" ||
        document.activeElement?.tagName === "TEXTAREA";

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z" && !e.shiftKey) {
        if (!isInput) {
          e.preventDefault();
          handleUndo();
        }
      } else if (
        ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === "z") ||
        ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "y")
      ) {
        if (!isInput) {
          e.preventDefault();
          handleRedo();
        }
      } else if (e.key === "Escape") {
        if (activeTool === "whiteout") {
          setActiveTool("select");
          setWhiteoutDraft(null);
        } else if (inlineEditingId) {
          if (inlineEditingId.startsWith("txt_anno_")) {
            cancelAnnotationEdit(inlineEditingId);
          } else {
            setInlineEditingId(null);
          }
        } else {
          setSelectedItemId(null);
        }
      } else if (
        selectedWhiteout &&
        !inlineEditingId &&
        ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(e.key)
      ) {
        if (!isInput) {
          e.preventDefault();
          const step = e.shiftKey ? 10 : 1;
          const canvas = pdfCanvasRef.current;
          const maxX = canvas ? canvas.width - selectedWhiteout.width : 2000;
          const maxY = canvas ? canvas.height - selectedWhiteout.height : 2000;

          let newX = selectedWhiteout.x;
          let newY = selectedWhiteout.y;
          if (e.key === "ArrowLeft") newX = Math.max(0, selectedWhiteout.x - step);
          if (e.key === "ArrowRight") newX = Math.min(maxX, selectedWhiteout.x + step);
          if (e.key === "ArrowUp") newY = Math.max(0, selectedWhiteout.y - step);
          if (e.key === "ArrowDown") newY = Math.min(maxY, selectedWhiteout.y + step);

          const canvasHeight = canvas ? canvas.height : 1000;
          const pdfX = Math.max(0, Math.round(newX / scale));
          const pdfY = Math.max(0, Math.round((canvasHeight - (newY + selectedWhiteout.height)) / scale));

          const updated = annotations.map((a) =>
            a.id === selectedWhiteout.id
              ? { ...a, x: newX, y: newY, pdfX, pdfY }
              : a
          );
          setAnnotations(updated);
          pushHistory(updated, [...pendingReplacements]);
        }
      } else if (
        selectedWhiteout &&
        !inlineEditingId &&
        (e.key === "Delete" || e.key === "Backspace") &&
        !isInput
      ) {
        e.preventDefault();
        handleDeleteAnnotation(selectedWhiteout.id);
      } else if (
        activeTextItem &&
        !inlineEditingId &&
        ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(e.key)
      ) {
        if (!isInput) {
          e.preventDefault();
          const step = e.shiftKey ? 10 : 1;
          const canvas = pdfCanvasRef.current;
          const maxX = canvas ? canvas.width - 50 : 1000;
          const maxY = canvas ? canvas.height - 20 : 1000;

          let newX = activeTextItem.x;
          let newY = activeTextItem.y;

          if (e.key === "ArrowLeft") newX = Math.max(0, activeTextItem.x - step);
          if (e.key === "ArrowRight") newX = Math.min(maxX, activeTextItem.x + step);
          if (e.key === "ArrowUp") newY = Math.max(0, activeTextItem.y - step);
          if (e.key === "ArrowDown") newY = Math.min(maxY, activeTextItem.y + step);

          if (activeTextItem.isExisting && selectedItem) {
            commitItemMovement(selectedItem, newX, newY);
          } else if (selectedAnnotation) {
            const canvasHeight = canvas ? canvas.height : 1000;
            const pdfX = Math.max(0, Math.round(newX / scale));
            const pdfY = Math.max(0, Math.round((canvasHeight - newY) / scale));
            const updated = annotations.map((a) =>
              a.id === selectedAnnotation.id && a.type === "text"
                ? { ...a, x: newX, y: newY, pdfX, pdfY }
                : a
            );
            setAnnotations(updated);
            pushHistory(updated, [...pendingReplacements]);
          }
        }
      } else if (
        selectedImage &&
        !inlineEditingId &&
        ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(e.key)
      ) {
        if (!isInput) {
          e.preventDefault();
          const step = e.shiftKey ? 10 : 1;
          const canvas = pdfCanvasRef.current;
          const maxX = canvas ? canvas.width - selectedImage.width : 2000;
          const maxY = canvas ? canvas.height - selectedImage.height : 2000;

          let newX = selectedImage.x;
          let newY = selectedImage.y;
          if (e.key === "ArrowLeft") newX = Math.max(0, selectedImage.x - step);
          if (e.key === "ArrowRight") newX = Math.min(maxX, selectedImage.x + step);
          if (e.key === "ArrowUp") newY = Math.max(0, selectedImage.y - step);
          if (e.key === "ArrowDown") newY = Math.min(maxY, selectedImage.y + step);

          const canvasHeight = canvas ? canvas.height : 1000;
          const pdfX = Math.max(0, Math.round(newX / scale));
          const pdfY = Math.max(0, Math.round((canvasHeight - (newY + selectedImage.height)) / scale));

          const updated = annotations.map((a) =>
            a.id === selectedImage.id
              ? { ...a, x: newX, y: newY, pdfX, pdfY }
              : a
          );
          setAnnotations(updated);
          pushHistory(updated, [...pendingReplacements]);
        }
      } else if (
        selectedImage &&
        !inlineEditingId &&
        (e.key === "Delete" || e.key === "Backspace") &&
        !isInput
      ) {
        e.preventDefault();
        handleDeleteAnnotation(selectedImage.id);
      } else if (
        selectedStroke &&
        !inlineEditingId &&
        ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.key) &&
        !isInput
      ) {
        e.preventDefault();
        const step = e.shiftKey ? 10 : 1;
        let dx = 0;
        let dy = 0;
        if (e.key === "ArrowUp") dy = -step;
        if (e.key === "ArrowDown") dy = step;
        if (e.key === "ArrowLeft") dx = -step;
        if (e.key === "ArrowRight") dx = step;

        const updated = annotations.map((a) => {
          if (a.id !== selectedStroke.id) return a;
          if (a.type === "freehand") {
            const movedPoints = a.points.map((p: DrawingPoint) => ({ x: p.x + dx, y: p.y + dy }));
            return {
              ...a,
              x: a.x + dx,
              y: a.y + dy,
              points: movedPoints,
            };
          }
          if (a.type === "highlight" || a.type === "underline" || a.type === "strikeout") {
            const movedPoints = a.points ? a.points.map((p: DrawingPoint) => ({ x: p.x + dx, y: p.y + dy })) : undefined;
            return {
              ...a,
              x: a.x + dx,
              y: a.y + dy,
              points: movedPoints,
            };
          }
          return a;
        });
        setAnnotations(updated);
        pushHistory(updated, [...pendingReplacements]);
      } else if (
        selectedStroke &&
        !inlineEditingId &&
        (e.key === "Delete" || e.key === "Backspace") &&
        !isInput
      ) {
        e.preventDefault();
        handleDeleteAnnotation(selectedStroke.id);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [
    handleUndo,
    handleRedo,
    activeTool,
    inlineEditingId,
    selectedItem,
    commitItemMovement,
    activeTextItem,
    selectedAnnotation,
    selectedImage,
    selectedWhiteout,
    selectedStroke,
    scale,
    annotations,
    pendingReplacements,
  ]);

  // Redact and permanently excise selected text (Rule 6 Compliance)
  const handleRedactSelectedItem = () => {
    if (!selectedItem || !pdfCanvasRef.current || !fileBuffer) return;

    const canvas = pdfCanvasRef.current;
    const pdfX = selectedItem.x / scale;
    const pdfY = (canvas.height - (selectedItem.y + selectedItem.height)) / scale;

    const redactReq: TextReplacementRequest = {
      id: selectedItem.id,
      page: currentPage,
      targetText: selectedItem.text,
      originalParts: selectedItem.originalParts,
      replacementText: "", // Empty string guarantees zero replacement glyphs are injected
      textColor: "#000000",
      x: Math.max(0, Math.round(pdfX)),
      y: Math.max(0, Math.round(pdfY)),
      fontSize: selectedItem.fontSize,
      originalWidth: Math.round(selectedItem.width / scale),
    };

    const updated = [
      ...pendingReplacements.filter(
        (r) => !(r.page === currentPage && r.targetText === selectedItem.text)
      ),
      redactReq,
    ];

    setPendingReplacements(updated);
    pendingReplacementsRef.current = updated;
    pushHistory([...annotations], updated);
    setInlineEditingId(null);
    refreshCanvasMasking(null, updated);
  };

  // Update styles of selected text from contextual toolbar
  const handleUpdateSelectedStyle = (updates: {
    fontSize?: number;
    fontFamily?: string;
    fontDisplayName?: string;
    isBold?: boolean;
    isItalic?: boolean;
    isUnderline?: boolean;
    color?: string;
  }) => {
    if (selectedItem) {
      setDetectedItems((prev) =>
        prev.map((item) => {
          if (item.id === selectedItem.id) {
            return {
              ...item,
              ...updates,
            };
          }
          return item;
        })
      );

      setPendingReplacements((prev) =>
        prev.map((r) => {
          if (
            r.id === selectedItem.id ||
            (r.page === currentPage && r.targetText === selectedItem.text)
          ) {
            return {
              ...r,
              fontSize: updates.fontSize ?? r.fontSize,
              fontFamily: updates.fontFamily ?? r.fontFamily,
              textColor: updates.color ?? r.textColor,
              isBold: updates.isBold ?? r.isBold,
              isItalic: updates.isItalic ?? r.isItalic,
              isUnderline: updates.isUnderline ?? r.isUnderline,
            };
          }
          return r;
        })
      );
      return;
    }

    if (selectedAnnotation) {
      const updated = annotations.map((a) =>
        a.id === selectedAnnotation.id ? { ...a, ...updates } : a
      );
      setAnnotations(updated);
      pushHistory(updated, [...pendingReplacements]);
      return;
    }
  };

  // Duplicate selected text item as a new movable layer
  const handleDuplicateSelectedItem = () => {
    if (selectedItem) {
      const newAnno: TextAnnotation = {
        id: `txt_anno_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
        type: "text",
        page: currentPage,
        text: inlineDraftText || selectedItem.text,
        x: selectedItem.x + 20,
        y: selectedItem.y + 20,
        pdfX: Math.round((selectedItem.x + 20) / scale),
        pdfY: Math.round((selectedItem.y + 20) / scale),
        fontSize: selectedItem.fontSize,
        fontFamily: selectedItem.fontFamily,
        color: selectedItem.color,
        isBold: selectedItem.isBold,
        isItalic: selectedItem.isItalic,
      };
      pushHistory([...annotations, newAnno], [...pendingReplacements]);
      setSelectedItemId(newAnno.id);
      return;
    }
    if (selectedAnnotation) {
      const newAnno: TextAnnotation = {
        id: `txt_anno_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
        type: "text",
        page: currentPage,
        text: selectedAnnotation.text,
        x: selectedAnnotation.x + 20,
        y: selectedAnnotation.y + 20,
        pdfX: Math.round((selectedAnnotation.x + 20) / scale),
        pdfY: Math.round((selectedAnnotation.y + 20) / scale),
        fontSize: selectedAnnotation.fontSize,
        fontFamily: selectedAnnotation.fontFamily,
        color: selectedAnnotation.color,
        isBold: selectedAnnotation.isBold,
        isItalic: selectedAnnotation.isItalic,
        isUnderline: selectedAnnotation.isUnderline,
      };
      pushHistory([...annotations, newAnno], [...pendingReplacements]);
      setSelectedItemId(newAnno.id);
      return;
    }
  };

  // Canvas Click (Add Text, Shapes, Links, Whiteout, Form Fields)
  const handleCanvasClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (activeTool === "select") {
      if (inlineEditingId && inlineEditingId.startsWith("txt_anno_")) {
        commitAnnotationEdit(inlineEditingId);
      } else if (inlineEditingId) {
        const item = detectedItems.find((it) => it.id === inlineEditingId);
        if (item) commitInlineEdit(item);
      }
      // Clicked on blank space -> deselect
      setSelectedItemId(null);
      setInlineEditingId(null);
      refreshCanvasMasking(null, pendingReplacements);
      return;
    }

    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.round(e.clientX - rect.left);
    const y = Math.round(e.clientY - rect.top);

    if (activeTool === "text") {
      const canvas = pdfCanvasRef.current;
      const canvasHeight = canvas ? canvas.height : 1000;
      const pdfX = Math.max(0, Math.round(x / scale));
      const pdfY = Math.max(0, Math.round((canvasHeight - y) / scale));
      const newId = `txt_anno_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;

      const newAnno: TextAnnotation = {
        id: newId,
        type: "text",
        page: currentPage,
        text: "",
        x,
        y,
        pdfX,
        pdfY,
        fontSize: 16,
        fontFamily: "Helvetica, Arial, sans-serif",
        color: "#000000",
        isBold: false,
        isItalic: false,
      };

      setAnnotations((prev) => [...prev, newAnno]);
      setActiveTool("select");
      setSelectedItemId(newId);
      setInlineEditingId(newId);
      setInlineDraftText("");

      // Automatically focus the input once mounted
      setTimeout(() => {
        if (newTextInputRef.current) {
          newTextInputRef.current.focus();
        }
      }, 50);
      return;
    } else if (activeTool === "link") {
      const url = prompt("Enter Link URL (e.g., https://example.com):", "https://");
      if (url) {
        const newLink: LinkAnnotation = {
          id: `link_${Date.now()}`,
          type: "link",
          page: currentPage,
          url,
          x,
          y,
          width: 140,
          height: 24,
        };
        pushHistory([...annotations, newLink], [...pendingReplacements]);
      }
      setActiveTool("select");
    } else if (activeTool.startsWith("form_")) {
      const fieldType = activeTool.replace("form_", "") as "text" | "checkbox" | "radio";
      const newForm: FormAnnotation = {
        id: `form_${Date.now()}`,
        type: "form_field",
        fieldType,
        page: currentPage,
        x,
        y,
        width: fieldType === "text" ? 140 : 20,
        height: fieldType === "text" ? 28 : 20,
        value: fieldType === "text" ? "" : false,
        name: `field_${Date.now()}`,
      };
      pushHistory([...annotations, newForm], [...pendingReplacements]);
      setActiveTool("select");
    } else if (activeTool === "whiteout") {
      // Handled via click-and-drag in handleCanvasPointerDown
      return;
    } else if (activeTool.startsWith("shape_")) {
      const shapeType = activeTool.replace("shape_", "") as
        | "rectangle"
        | "circle"
        | "line"
        | "arrow";
      const newShape: ShapeAnnotation = {
        id: `shape_${Date.now()}`,
        type: "shape",
        shapeType,
        page: currentPage,
        x,
        y,
        width: shapeType === "line" || shapeType === "arrow" ? 120 : 100,
        height: shapeType === "line" || shapeType === "arrow" ? 4 : 70,
        strokeColor: "#dc2626",
        strokeWidth: 2,
        fillColor: "transparent",
      };
      pushHistory([...annotations, newShape], [...pendingReplacements]);
      setActiveTool("select");
    }
  };

  // Freehand Drawing Handlers (Pen & Highlighter)
  const generateSvgPath = (points: DrawingPoint[]): string => {
    if (!points || points.length === 0) return "";
    if (points.length === 1) {
      return `M ${points[0].x} ${points[0].y} L ${points[0].x + 0.1} ${points[0].y + 0.1}`;
    }
    let d = `M ${points[0].x} ${points[0].y}`;
    for (let i = 1; i < points.length; i++) {
      d += ` L ${points[i].x} ${points[i].y}`;
    }
    return d;
  };

  const startDrawing = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (
      activeTool !== "pen" &&
      activeTool !== "highlight" &&
      activeTool !== "underline" &&
      activeTool !== "strikeout"
    )
      return;
    if (e.button !== 0) return;
    setIsDrawing(true);

    const canvas = drawCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const rect = canvas.getBoundingClientRect();
    const x = Math.round(e.clientX - rect.left);
    const y = Math.round(e.clientY - rect.top);

    currentStrokePointsRef.current = [{ x, y }];

    ctx.beginPath();
    ctx.moveTo(x, y);

    if (activeTool === "highlight") {
      ctx.strokeStyle = "rgba(250, 204, 21, 0.4)";
      ctx.lineWidth = 20;
      ctx.lineCap = "square";
    } else if (activeTool === "underline") {
      ctx.strokeStyle = "#3b82f6";
      ctx.lineWidth = 3;
      ctx.lineCap = "round";
    } else if (activeTool === "strikeout") {
      ctx.strokeStyle = "#ef4444";
      ctx.lineWidth = 3;
      ctx.lineCap = "round";
    } else {
      ctx.strokeStyle = "#dc2626";
      ctx.lineWidth = 3;
      ctx.lineCap = "round";
    }
  };

  const draw = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!isDrawing) return;
    const canvas = drawCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const rect = canvas.getBoundingClientRect();
    const x = Math.round(e.clientX - rect.left);
    const y = Math.round(e.clientY - rect.top);

    currentStrokePointsRef.current.push({ x, y });

    ctx.lineTo(x, y);
    ctx.stroke();
  };

  const stopDrawing = () => {
    if (!isDrawing) return;
    setIsDrawing(false);

    const canvas = drawCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (ctx) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    }

    const rawPoints = [...currentStrokePointsRef.current];
    currentStrokePointsRef.current = [];

    // Rule 4: Collect pointer points during drawing; ignore accidental single clicks (< 2 points)
    if (rawPoints.length < 2) return;

    // Calculate bounding box
    let minX = rawPoints[0].x;
    let minY = rawPoints[0].y;
    let maxX = rawPoints[0].x;
    let maxY = rawPoints[0].y;
    for (const p of rawPoints) {
      if (p.x < minX) minX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.x > maxX) maxX = p.x;
      if (p.y > maxY) maxY = p.y;
    }

    const isHl = activeTool === "highlight";
    const pad = isHl ? 12 : 6;
    const boxX = Math.max(0, minX - pad);
    const boxY = Math.max(0, minY - pad);
    const boxW = Math.max(16, maxX - minX + pad * 2);
    const boxH = Math.max(16, maxY - minY + pad * 2);

    let newAnnotation: AnyEditorAnnotation;
    if (activeTool === "pen") {
      newAnnotation = {
        id: `freehand_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
        type: "freehand",
        page: currentPage,
        points: rawPoints,
        color: "#dc2626",
        strokeWidth: 3,
        opacity: 1,
        x: boxX,
        y: boxY,
        width: boxW,
        height: boxH,
      } as FreehandAnnotation;
    } else if (activeTool === "highlight") {
      newAnnotation = {
        id: `hl_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
        type: "highlight",
        page: currentPage,
        points: rawPoints,
        color: "#facc15",
        strokeWidth: 20,
        opacity: 0.4,
        x: boxX,
        y: boxY,
        width: boxW,
        height: boxH,
      } as HighlightAnnotation;
    } else if (activeTool === "underline") {
      newAnnotation = {
        id: `ul_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
        type: "underline",
        page: currentPage,
        points: rawPoints,
        color: "#3b82f6",
        strokeWidth: 3,
        opacity: 1,
        x: boxX,
        y: boxY,
        width: boxW,
        height: boxH,
      } as HighlightAnnotation;
    } else {
      newAnnotation = {
        id: `so_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
        type: "strikeout",
        page: currentPage,
        points: rawPoints,
        color: "#ef4444",
        strokeWidth: 3,
        opacity: 1,
        x: boxX,
        y: boxY,
        width: boxW,
        height: boxH,
      } as HighlightAnnotation;
    }

    const updated = [...annotations, newAnnotation];
    setAnnotations(updated);
    pushHistory(updated, [...pendingReplacements]);
    setSelectedItemId(newAnnotation.id);
  };

  // Stroke & Highlight Handlers (Move, Color, Width, Opacity, Duplicate, Delete)
  const handleStrokePointerDown = (
    stroke: FreehandAnnotation | HighlightAnnotation,
    e: React.PointerEvent<HTMLDivElement>
  ) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    setSelectedItemId(stroke.id);

    const startClientX = e.clientX;
    const startClientY = e.clientY;
    const origPoints = stroke.points ? stroke.points.map((p) => ({ ...p })) : [];
    const origX = stroke.x;
    const origY = stroke.y;
    let hasMoved = false;

    const onPointerMove = (moveEvt: PointerEvent) => {
      const dx = moveEvt.clientX - startClientX;
      const dy = moveEvt.clientY - startClientY;
      if (Math.hypot(dx, dy) > 3) {
        hasMoved = true;
        setAnnotations((prev) =>
          prev.map((a) => {
            if (a.id !== stroke.id) return a;
            const movedPoints = origPoints.map((p) => ({ x: p.x + dx, y: p.y + dy }));
            return {
              ...a,
              x: Math.round(origX + dx),
              y: Math.round(origY + dy),
              points: movedPoints,
            };
          })
        );
      }
    };

    const onPointerUp = (upEvt: PointerEvent) => {
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);

      if (hasMoved) {
        const dx = upEvt.clientX - startClientX;
        const dy = upEvt.clientY - startClientY;
        setAnnotations((prev) => {
          const finalPoints = origPoints.map((p) => ({
            x: Math.round(p.x + dx),
            y: Math.round(p.y + dy),
          }));
          const updated = prev.map((a) =>
            a.id === stroke.id
              ? {
                  ...a,
                  x: Math.round(origX + dx),
                  y: Math.round(origY + dy),
                  points: finalPoints,
                }
              : a
          );
          pushHistory(updated, [...pendingReplacements]);
          return updated;
        });
      }
    };

    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
  };

  const handleUpdateStroke = (
    id: string,
    updates: Partial<FreehandAnnotation | HighlightAnnotation>
  ) => {
    const updated = annotations.map((a) =>
      a.id === id ? ({ ...a, ...updates } as AnyEditorAnnotation) : a
    );
    setAnnotations(updated);
    pushHistory(updated, [...pendingReplacements]);
  };

  const handleDuplicateStroke = (id: string) => {
    const target = annotations.find(
      (a) =>
        a.id === id &&
        (a.type === "freehand" ||
          a.type === "highlight" ||
          a.type === "underline" ||
          a.type === "strikeout")
    ) as FreehandAnnotation | HighlightAnnotation | undefined;
    if (!target) return;
    const newId = `${target.type}_${Date.now()}_dup`;
    let duplicated: AnyEditorAnnotation;
    if (target.type === "freehand") {
      duplicated = {
        ...target,
        id: newId,
        x: target.x + 20,
        y: target.y + 20,
        points: target.points.map((p) => ({ x: p.x + 20, y: p.y + 20 })),
      };
    } else {
      duplicated = {
        ...target,
        id: newId,
        x: target.x + 20,
        y: target.y + 20,
        points: target.points
          ? target.points.map((p) => ({ x: p.x + 20, y: p.y + 20 }))
          : undefined,
      };
    }
    const updated = [...annotations, duplicated];
    setAnnotations(updated);
    setSelectedItemId(newId);
    pushHistory(updated, [...pendingReplacements]);
  };

  // Direct Whiteout Drawing Handler (Sejda-Style Click-and-Drag)
  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activeTool !== "whiteout" || e.button !== 0) return;
    const canvas = pdfCanvasRef.current;
    if (!canvas) return;

    const rect = canvas.getBoundingClientRect();
    const startX = Math.max(0, Math.min(canvas.width, Math.round(e.clientX - rect.left)));
    const startY = Math.max(0, Math.min(canvas.height, Math.round(e.clientY - rect.top)));

    setWhiteoutDraft({ startX, startY, currentX: startX, currentY: startY });

    const onPointerMove = (moveEvt: PointerEvent) => {
      const currentX = Math.max(0, Math.min(canvas.width, Math.round(moveEvt.clientX - rect.left)));
      const currentY = Math.max(0, Math.min(canvas.height, Math.round(moveEvt.clientY - rect.top)));
      setWhiteoutDraft((prev) => (prev ? { ...prev, currentX, currentY } : null));
    };

    const onPointerUp = (upEvt: PointerEvent) => {
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);

      const endX = Math.max(0, Math.min(canvas.width, Math.round(upEvt.clientX - rect.left)));
      const endY = Math.max(0, Math.min(canvas.height, Math.round(upEvt.clientY - rect.top)));

      const left = Math.min(startX, endX);
      const top = Math.min(startY, endY);
      let w = Math.abs(endX - startX);
      let h = Math.abs(endY - startY);

      if (w < 8 && h < 8) {
        w = 120;
        h = 24;
      }

      const canvasHeight = canvas.height;
      const pdfX = Math.max(0, Math.round(left / scale));
      const pdfY = Math.max(0, Math.round((canvasHeight - (top + h)) / scale));
      const pdfWidth = Math.round(w / scale);
      const pdfHeight = Math.round(h / scale);

      const newId = `whiteout_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
      const newWhiteout: WhiteoutAnnotation = {
        id: newId,
        type: "whiteout",
        page: currentPage,
        x: left,
        y: top,
        width: w,
        height: h,
        color: "#FFFFFF",
        borderStyle: "none",
        borderWidth: 0,
        opacity: 1,
        isVisualOnly: true,
        pdfX,
        pdfY,
        pdfWidth,
        pdfHeight,
      };

      setWhiteoutDraft(null);
      setSelectedItemId(newId);
      setActiveTool("select");
      const updated = [...annotations, newWhiteout];
      setAnnotations(updated);
      pushHistory(updated, [...pendingReplacements]);
    };

    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
  };

  // Whiteout Transformations: Move, Resize, Duplicate, Style
  const handleWhiteoutPointerDown = (
    w: WhiteoutAnnotation,
    e: React.PointerEvent<HTMLDivElement>
  ) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    setSelectedItemId(w.id);

    const startClientX = e.clientX;
    const startClientY = e.clientY;
    const startX = w.x;
    const startY = w.y;
    let hasMoved = false;

    const onPointerMove = (moveEvt: PointerEvent) => {
      const dx = (moveEvt.clientX - startClientX) / scale;
      const dy = (moveEvt.clientY - startClientY) / scale;
      if (!hasMoved && Math.hypot(dx, dy) > 3) {
        hasMoved = true;
      }
      if (hasMoved) {
        const canvas = pdfCanvasRef.current;
        const maxX = canvas ? canvas.width - 10 : 2000;
        const maxY = canvas ? canvas.height - 10 : 2000;
        const nextX = Math.max(0, Math.min(maxX, Math.round(startX + dx)));
        const nextY = Math.max(0, Math.min(maxY, Math.round(startY + dy)));

        setAnnotations((prev) =>
          prev.map((a) => (a.id === w.id ? { ...a, x: nextX, y: nextY } : a))
        );
      }
    };

    const onPointerUp = (upEvt: PointerEvent) => {
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);

      if (hasMoved) {
        const dx = (upEvt.clientX - startClientX) / scale;
        const dy = (upEvt.clientY - startClientY) / scale;
        const canvas = pdfCanvasRef.current;
        const canvasHeight = canvas ? canvas.height : 1000;
        const finalX = Math.max(0, Math.round(startX + dx));
        const finalY = Math.max(0, Math.round(startY + dy));
        const pdfX = Math.max(0, Math.round(finalX / scale));
        const pdfY = Math.max(0, Math.round((canvasHeight - (finalY + w.height)) / scale));

        setAnnotations((prev) => {
          const updated = prev.map((a) =>
            a.id === w.id ? { ...a, x: finalX, y: finalY, pdfX, pdfY } : a
          );
          pushHistory(updated, [...pendingReplacements]);
          return updated;
        });
      }
    };

    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
  };

  const handleWhiteoutResizePointerDown = (
    w: WhiteoutAnnotation,
    handle: "nw" | "n" | "ne" | "e" | "se" | "s" | "sw" | "w",
    e: React.PointerEvent<HTMLDivElement>
  ) => {
    if (e.button !== 0) return;
    e.stopPropagation();

    const startClientX = e.clientX;
    const startClientY = e.clientY;
    const startX = w.x;
    const startY = w.y;
    const startW = w.width;
    const startH = w.height;
    let hasMoved = false;

    const onPointerMove = (moveEvt: PointerEvent) => {
      const dx = (moveEvt.clientX - startClientX) / scale;
      const dy = (moveEvt.clientY - startClientY) / scale;
      if (!hasMoved && Math.hypot(dx, dy) > 2) {
        hasMoved = true;
      }
      if (hasMoved) {
        let newX = startX;
        let newY = startY;
        let newW = startW;
        let newH = startH;

        if (handle === "se") {
          newW = Math.max(10, startW + dx);
          newH = Math.max(10, startH + dy);
        } else if (handle === "e") {
          newW = Math.max(10, startW + dx);
        } else if (handle === "s") {
          newH = Math.max(10, startH + dy);
        } else if (handle === "sw") {
          newW = Math.max(10, startW - dx);
          newH = Math.max(10, startH + dy);
          newX = startX + (startW - newW);
        } else if (handle === "w") {
          newW = Math.max(10, startW - dx);
          newX = startX + (startW - newW);
        } else if (handle === "ne") {
          newW = Math.max(10, startW + dx);
          newH = Math.max(10, startH - dy);
          newY = startY + (startH - newH);
        } else if (handle === "n") {
          newH = Math.max(10, startH - dy);
          newY = startY + (startH - newH);
        } else if (handle === "nw") {
          newW = Math.max(10, startW - dx);
          newH = Math.max(10, startH - dy);
          newX = startX + (startW - newW);
          newY = startY + (startH - newH);
        }

        setAnnotations((prev) =>
          prev.map((a) =>
            a.id === w.id
              ? { ...a, x: Math.max(0, newX), y: Math.max(0, newY), width: newW, height: newH }
              : a
          )
        );
      }
    };

    const onPointerUp = () => {
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);

      if (hasMoved) {
        setAnnotations((prev) => {
          const current = prev.find((a) => a.id === w.id) as WhiteoutAnnotation | undefined;
          if (current) {
            const canvas = pdfCanvasRef.current;
            const canvasHeight = canvas ? canvas.height : 1000;
            const pdfX = Math.max(0, Math.round(current.x / scale));
            const pdfY = Math.max(0, Math.round((canvasHeight - (current.y + current.height)) / scale));
            const pdfWidth = Math.round(current.width / scale);
            const pdfHeight = Math.round(current.height / scale);

            const updated = prev.map((a) =>
              a.id === w.id ? { ...a, pdfX, pdfY, pdfWidth, pdfHeight } : a
            );
            pushHistory(updated, [...pendingReplacements]);
            return updated;
          }
          return prev;
        });
      }
    };

    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
  };

  const handleDuplicateWhiteout = (id: string) => {
    const target = annotations.find((a) => a.id === id && a.type === "whiteout") as WhiteoutAnnotation | undefined;
    if (!target) return;
    const canvas = pdfCanvasRef.current;
    const maxX = canvas ? canvas.width - target.width : 2000;
    const maxY = canvas ? canvas.height - target.height : 2000;
    const newId = `whiteout_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
    const newWhiteout: WhiteoutAnnotation = {
      ...target,
      id: newId,
      x: Math.min(maxX, target.x + 20),
      y: Math.min(maxY, target.y + 20),
    };
    const updated = [...annotations, newWhiteout];
    setAnnotations(updated);
    setSelectedItemId(newId);
    pushHistory(updated, [...pendingReplacements]);
  };

  const handleUpdateWhiteout = (id: string, updates: Partial<WhiteoutAnnotation>) => {
    const updated = annotations.map((a) =>
      a.id === id && a.type === "whiteout" ? { ...a, ...updates } : a
    );
    setAnnotations(updated);
    pushHistory(updated, [...pendingReplacements]);
  };

  // Image Transformations: Move, Resize, Rotate, Duplicate, Opacity
  const handleRotateImage = (imgId: string, deltaDeg: number) => {
    const updated = annotations.map((a) => {
      if (a.id === imgId && (a.type === "image" || a.type === "signature")) {
        const currentRot = a.rotation || 0;
        const newRot = ((currentRot + deltaDeg) % 360 + 360) % 360;
        return { ...a, rotation: newRot };
      }
      return a;
    });
    setAnnotations(updated);
    pushHistory(updated, [...pendingReplacements]);
  };

  const handleCycleOpacity = (imgId: string) => {
    const updated = annotations.map((a) => {
      if (a.id === imgId && (a.type === "image" || a.type === "signature")) {
        const current = typeof a.opacity === "number" ? a.opacity : 1;
        const next = current <= 0.26 ? 1 : current <= 0.51 ? 0.25 : current <= 0.76 ? 0.5 : 0.75;
        return { ...a, opacity: next };
      }
      return a;
    });
    setAnnotations(updated);
    pushHistory(updated, [...pendingReplacements]);
  };

  const handleDuplicateImage = (imgId: string) => {
    const target = annotations.find((a) => a.id === imgId) as (ImageStampAnnotation | SignatureAnnotation | undefined);
    if (!target) return;
    const canvas = pdfCanvasRef.current;
    const maxX = canvas ? canvas.width - target.width : 2000;
    const maxY = canvas ? canvas.height - target.height : 2000;
    const newId = `img_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
    const newImg: ImageStampAnnotation = {
      ...target,
      type: "image",
      id: newId,
      x: Math.min(maxX, target.x + 20),
      y: Math.min(maxY, target.y + 20),
    };
    const updated = [...annotations, newImg];
    setAnnotations(updated);
    setSelectedItemId(newId);
    pushHistory(updated, [...pendingReplacements]);
  };

  const handleImagePointerDown = (
    img: ImageStampAnnotation | SignatureAnnotation,
    e: React.PointerEvent<HTMLDivElement>
  ) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    setSelectedItemId(img.id);

    const startClientX = e.clientX;
    const startClientY = e.clientY;
    const startX = img.x;
    const startY = img.y;
    let hasMoved = false;

    const onPointerMove = (moveEvt: PointerEvent) => {
      const dx = (moveEvt.clientX - startClientX) / scale;
      const dy = (moveEvt.clientY - startClientY) / scale;
      if (!hasMoved && Math.hypot(dx, dy) > 3) {
        hasMoved = true;
      }
      if (hasMoved) {
        const canvas = pdfCanvasRef.current;
        const maxX = canvas ? canvas.width - 20 : 2000;
        const maxY = canvas ? canvas.height - 20 : 2000;
        const nextX = Math.max(0, Math.min(maxX, Math.round(startX + dx)));
        const nextY = Math.max(0, Math.min(maxY, Math.round(startY + dy)));

        setAnnotations((prev) =>
          prev.map((a) => (a.id === img.id ? { ...a, x: nextX, y: nextY } : a))
        );
      }
    };

    const onPointerUp = (upEvt: PointerEvent) => {
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);

      if (hasMoved) {
        const dx = (upEvt.clientX - startClientX) / scale;
        const dy = (upEvt.clientY - startClientY) / scale;
        const canvas = pdfCanvasRef.current;
        const canvasHeight = canvas ? canvas.height : 1000;
        const finalX = Math.max(0, Math.round(startX + dx));
        const finalY = Math.max(0, Math.round(startY + dy));
        const pdfX = Math.max(0, Math.round(finalX / scale));
        const pdfY = Math.max(0, Math.round((canvasHeight - (finalY + img.height)) / scale));

        setAnnotations((prev) => {
          const updated = prev.map((a) =>
            a.id === img.id ? { ...a, x: finalX, y: finalY, pdfX, pdfY } : a
          );
          pushHistory(updated, [...pendingReplacements]);
          return updated;
        });
      }
    };

    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
  };

  const handleResizePointerDown = (
    img: ImageStampAnnotation | SignatureAnnotation,
    handle: "nw" | "n" | "ne" | "e" | "se" | "s" | "sw" | "w",
    e: React.PointerEvent<HTMLDivElement>
  ) => {
    if (e.button !== 0) return;
    e.stopPropagation();

    const startClientX = e.clientX;
    const startClientY = e.clientY;
    const startX = img.x;
    const startY = img.y;
    const startW = img.width;
    const startH = img.height;
    const aspectRatio = img.aspectRatio || (startW / Math.max(1, startH));
    let hasMoved = false;

    const onPointerMove = (moveEvt: PointerEvent) => {
      const dx = (moveEvt.clientX - startClientX) / scale;
      const dy = (moveEvt.clientY - startClientY) / scale;
      if (!hasMoved && Math.hypot(dx, dy) > 2) {
        hasMoved = true;
      }
      if (hasMoved) {
        let newX = startX;
        let newY = startY;
        let newW = startW;
        let newH = startH;
        const keepAspect = !moveEvt.shiftKey;

        if (handle === "se") {
          newW = Math.max(24, startW + dx);
          newH = keepAspect ? Math.round(newW / aspectRatio) : Math.max(24, startH + dy);
        } else if (handle === "e") {
          newW = Math.max(24, startW + dx);
        } else if (handle === "s") {
          newH = Math.max(24, startH + dy);
        } else if (handle === "sw") {
          newW = Math.max(24, startW - dx);
          newH = keepAspect ? Math.round(newW / aspectRatio) : Math.max(24, startH + dy);
          newX = startX + (startW - newW);
        } else if (handle === "w") {
          newW = Math.max(24, startW - dx);
          newX = startX + (startW - newW);
        } else if (handle === "ne") {
          newW = Math.max(24, startW + dx);
          newH = keepAspect ? Math.round(newW / aspectRatio) : Math.max(24, startH - dy);
          newY = startY + (startH - newH);
        } else if (handle === "n") {
          newH = Math.max(24, startH - dy);
          newY = startY + (startH - newH);
        } else if (handle === "nw") {
          newW = Math.max(24, startW - dx);
          newH = keepAspect ? Math.round(newW / aspectRatio) : Math.max(24, startH - dy);
          newX = startX + (startW - newW);
          newY = startY + (startH - newH);
        }

        setAnnotations((prev) =>
          prev.map((a) =>
            a.id === img.id
              ? { ...a, x: Math.max(0, newX), y: Math.max(0, newY), width: newW, height: newH }
              : a
          )
        );
      }
    };

    const onPointerUp = () => {
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);

      if (hasMoved) {
        setAnnotations((prev) => {
          const current = prev.find((a) => a.id === img.id) as (ImageStampAnnotation | SignatureAnnotation | undefined);
          if (current) {
            const canvas = pdfCanvasRef.current;
            const canvasHeight = canvas ? canvas.height : 1000;
            const pdfX = Math.max(0, Math.round(current.x / scale));
            const pdfY = Math.max(0, Math.round((canvasHeight - (current.y + current.height)) / scale));
            const pdfWidth = Math.round(current.width / scale);
            const pdfHeight = Math.round(current.height / scale);

            const updated = prev.map((a) =>
              a.id === img.id ? { ...a, pdfX, pdfY, pdfWidth, pdfHeight } : a
            );
            pushHistory(updated, [...pendingReplacements]);
            return updated;
          }
          return prev;
        });
      }
    };

    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
  };

  const handleRotatePointerDown = (
    img: ImageStampAnnotation | SignatureAnnotation,
    e: React.PointerEvent<HTMLDivElement>
  ) => {
    if (e.button !== 0) return;
    e.stopPropagation();

    const canvas = pdfCanvasRef.current;
    if (!canvas) return;
    const canvasRect = canvas.getBoundingClientRect();
    const centerX = canvasRect.left + (img.x + img.width / 2) * scale;
    const centerY = canvasRect.top + (img.y + img.height / 2) * scale;
    let hasMoved = false;

    const onPointerMove = (moveEvt: PointerEvent) => {
      hasMoved = true;
      const angleRad = Math.atan2(moveEvt.clientY - centerY, moveEvt.clientX - centerX);
      const angleDeg = (angleRad * 180) / Math.PI + 90;
      const normalized = ((angleDeg % 360) + 360) % 360;
      const finalAngle = moveEvt.shiftKey ? Math.round(normalized) : Math.round(normalized / 15) * 15 % 360;

      setAnnotations((prev) =>
        prev.map((a) => (a.id === img.id ? { ...a, rotation: finalAngle } : a))
      );
    };

    const onPointerUp = () => {
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);

      if (hasMoved) {
        setAnnotations((prev) => {
          pushHistory(prev, [...pendingReplacements]);
          return prev;
        });
      }
    };

    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
  };

  // Image Upload handler
  const handleImageFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const uploadedFile = e.target.files?.[0];
    if (!uploadedFile) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const dataUrl = event.target?.result as string;
      const imgObj = new Image();
      imgObj.onload = () => {
        const aspect = imgObj.naturalWidth / Math.max(1, imgObj.naturalHeight);
        const w = Math.min(220, Math.max(80, Math.round(160 * aspect)));
        const h = Math.round(w / aspect);
        const newImg: ImageStampAnnotation = {
          id: `img_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
          type: "image",
          page: currentPage,
          dataUrl,
          x: 100,
          y: 100,
          width: w,
          height: h,
          aspectRatio: aspect,
          rotation: 0,
          opacity: 1,
          name: uploadedFile.name,
        };
        setSelectedItemId(newImg.id);
        const updated = [...annotations, newImg];
        setAnnotations(updated);
        pushHistory(updated, [...pendingReplacements]);
      };
      imgObj.src = dataUrl;
    };
    reader.readAsDataURL(uploadedFile);
  };

  // Signature insertion handler
  const handleInsertSignature = (sig: {
    dataUrl: string;
    signatureType: "draw" | "type" | "upload";
    width: number;
    height: number;
  }) => {
    const newSig: SignatureAnnotation = {
      id: `sig_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      type: "signature",
      page: currentPage,
      dataUrl: sig.dataUrl,
      signatureType: sig.signatureType,
      x: 100,
      y: 100,
      width: sig.width,
      height: sig.height,
      aspectRatio: sig.width / Math.max(1, sig.height),
      rotation: 0,
      opacity: 1,
    };
    setSelectedItemId(newSig.id);
    const updated = [...annotations, newSig];
    setAnnotations(updated);
    pushHistory(updated, [...pendingReplacements]);
  };

  // Delete Annotation
  const handleDeleteAnnotation = (id: string) => {
    if (selectedItemId === id) {
      setSelectedItemId(null);
    }
    const updated = annotations.filter((a) => a.id !== id);
    setAnnotations(updated);
    pushHistory(updated, [...pendingReplacements]);
  };

  // Save & Apply Changes (Genuine Content Stream Surgery + Overlays)
  const handleApplyAndSave = async () => {
    if (!file || !fileBuffer) return;

    setIsProcessing(true);
    setStatusMessage("Executing content stream surgery and embedding modifications...");
    setFontSubstitutionNotice(null);

    try {
      let activeBuffer = fileBuffer;

      // Stage 1: Genuine Content Stream Surgery for queued text replacements
      let effectiveReplacements = [...pendingReplacementsRef.current];
      if (inlineEditingIdRef.current && pdfCanvasRef.current) {
        const activeItem = detectedItems.find((it) => it.id === inlineEditingIdRef.current);
        const currentDraft = inlineDraftTextRef.current;
        if (activeItem && currentDraft.trim() && currentDraft !== activeItem.text) {
          const canvas = pdfCanvasRef.current;
          const pdfX = activeItem.x / scale;
          const pdfY = (canvas.height - (activeItem.y + activeItem.height)) / scale;
          const target = activeItem.originalText || activeItem.text;

          const inFlightReq: TextReplacementRequest = {
            id: activeItem.id,
            page: currentPage,
            targetText: target,
            originalParts: activeItem.originalParts || [target],
            replacementText: currentDraft,
            fontFamily: activeItem.fontFamily,
            textColor: activeItem.color || "#000000",
            x: Math.max(0, Math.round(pdfX)),
            y: Math.max(0, Math.round(pdfY)),
            fontSize: activeItem.fontSize,
            originalWidth: Math.round(activeItem.width / scale),
            isBold: activeItem.isBold,
            isItalic: activeItem.isItalic,
            isUnderline: activeItem.isUnderline,
          };

          effectiveReplacements = [
            ...effectiveReplacements.filter(
              (r) =>
                !(
                  r.page === currentPage &&
                  (r.id === activeItem.id || r.targetText === target || r.targetText === activeItem.text)
                )
            ),
            inFlightReq,
          ];
        }
      }

      // Flush in-flight text annotation edits if user was typing in a newly added text box
      let effectiveAnnotations = [...annotationsRef.current];
      if (inlineEditingIdRef.current) {
        const textAnno = effectiveAnnotations.find(
          (a) => a.id === inlineEditingIdRef.current && a.type === "text"
        ) as TextAnnotation | undefined;
        if (textAnno) {
          const textToCommit = inlineDraftTextRef.current.trim();
          if (textToCommit) {
            effectiveAnnotations = effectiveAnnotations.map((a) =>
              a.id === textAnno.id ? { ...a, text: textToCommit } : a
            );
          } else {
            effectiveAnnotations = effectiveAnnotations.filter((a) => a.id !== textAnno.id);
          }
        }
      }

      if (effectiveReplacements.length > 0) {
        setStatusMessage("Excising target text operators and injecting replacement glyphs...");
        const surgeryResult = await exciseAndReplaceContentStreamText(
          activeBuffer,
          effectiveReplacements
        );
        activeBuffer = surgeryResult.modifiedBytes.buffer.slice(
          surgeryResult.modifiedBytes.byteOffset,
          surgeryResult.modifiedBytes.byteOffset + surgeryResult.modifiedBytes.byteLength
        ) as ArrayBuffer;

        const fontSubstituted = surgeryResult.results.some((r) => r.fontSubstituted);
        if (fontSubstituted) {
          setFontSubstitutionNotice(
            "Original document fonts were preserved for unmodified content. Replacement text was injected using Helvetica-Bold fallback font per licensing constraints."
          );
        }
      }

      // Stage 2: Embed user annotations, shapes, whiteout, signatures and sync PDF metadata
      setStatusMessage("Synchronizing PDF document metadata and layers...");
      const pdfDoc = await PDFDocument.load(activeBuffer);

      // Synchronize PDF Document Metadata
      const cleanTitle = (documentTitle || file.name).replace(/\.pdf$/i, "").trim();
      if (cleanTitle) {
        try {
          pdfDoc.setTitle(cleanTitle);
        } catch {}
      }
      try {
        pdfDoc.setModificationDate(new Date());
      } catch {}

      const hasAnnotations = effectiveAnnotations.length > 0;
      let finalPdfBytes: Uint8Array;

      if (hasAnnotations) {
        setStatusMessage("Embedding annotations, signatures, and visual overlays...");
        const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
        const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
        const fontTimes = await pdfDoc.embedFont(StandardFonts.TimesRoman);
        const fontTimesBold = await pdfDoc.embedFont(StandardFonts.TimesRomanBold);
        const fontCourier = await pdfDoc.embedFont(StandardFonts.Courier);
        const fontCourierBold = await pdfDoc.embedFont(StandardFonts.CourierBold);
        const pages = pdfDoc.getPages();

        for (let pageIdx = 0; pageIdx < pages.length; pageIdx++) {
          const pageNum = pageIdx + 1;
          const page = pages[pageIdx];
          const { width, height } = page.getSize();
          const pageCanvasWidth = pdfCanvasRef.current?.width || width;
          const pageCanvasHeight = pdfCanvasRef.current?.height || height;
          const scaleX = width / pageCanvasWidth;
          const scaleY = height / pageCanvasHeight;

          // 1. Text Annotations (Newly added text objects)
          const pageTexts = annotations.filter(
            (a) => a.page === pageNum && a.type === "text"
          ) as TextAnnotation[];
          for (const t of pageTexts) {
            // Ignore empty strings or initial placeholder per Phase 2 Step 4
            if (!t.text || !t.text.trim() || t.text === "Click to edit text") continue;

            const fontLower = (t.fontFamily || "").toLowerCase();
            const isSans =
              fontLower.includes("sans") ||
              fontLower.includes("arial") ||
              fontLower.includes("helvetica") ||
              fontLower.includes("liberation") ||
              fontLower.includes("inter") ||
              fontLower.includes("verdana");
            let selectedFont = font;
            if (!isSans && (fontLower.includes("times") || fontLower.includes("serif") || fontLower.includes("roman"))) {
              selectedFont = t.isBold ? fontTimesBold : fontTimes;
            } else if (fontLower.includes("courier") || fontLower.includes("mono")) {
              selectedFont = t.isBold ? fontCourierBold : fontCourier;
            } else {
              selectedFont = t.isBold ? fontBold : font;
            }

            let tr = 0, tg = 0, tb = 0;
            if (t.color && t.color.startsWith("#") && t.color.length === 7) {
              tr = parseInt(t.color.substring(1, 3), 16) / 255;
              tg = parseInt(t.color.substring(3, 5), 16) / 255;
              tb = parseInt(t.color.substring(5, 7), 16) / 255;
            }

            const pdfX = t.pdfX !== undefined ? t.pdfX : t.x * scaleX;
            const pdfY = t.pdfY !== undefined ? t.pdfY : height - t.y * scaleY - t.fontSize;

            page.drawText(t.text, {
              x: Math.max(0, pdfX),
              y: Math.max(0, pdfY),
              size: t.fontSize,
              font: selectedFont,
              color: rgb(tr, tg, tb),
            });
          }

          // 2. Whiteout rectangles (Visual covering with vector fidelity)
          const pageWhiteouts = annotations.filter(
            (a) => a.page === pageNum && a.type === "whiteout"
          ) as WhiteoutAnnotation[];
          for (const w of pageWhiteouts) {
            const pdfX = w.x * scaleX;
            const pdfY = height - (w.y + w.height) * scaleY;
            let r = 1, g = 1, b = 1;
            if (w.color && w.color.startsWith("#") && w.color.length === 7) {
              r = parseInt(w.color.substring(1, 3), 16) / 255;
              g = parseInt(w.color.substring(3, 5), 16) / 255;
              b = parseInt(w.color.substring(5, 7), 16) / 255;
            }
            const opacity = typeof w.opacity === "number" ? w.opacity : 1;
            const rectOpts: any = {
              x: Math.max(0, pdfX),
              y: Math.max(0, pdfY),
              width: w.width * scaleX,
              height: w.height * scaleY,
              color: rgb(r, g, b),
              opacity,
            };
            if (w.borderStyle && w.borderStyle !== "none" && (w.borderWidth || 0) > 0) {
              rectOpts.borderWidth = (w.borderWidth || 1) * scaleX;
              rectOpts.borderColor = rgb(0.8, 0.8, 0.8);
            }
            page.drawRectangle(rectOpts);
          }

          // 3. Freehand Drawings & Highlights (Vector Line & Rectangle Preservation)
          const pageDrawingsAndHighlights = annotations.filter(
            (a) =>
              a.page === pageNum &&
              (a.type === "freehand" ||
                a.type === "highlight" ||
                a.type === "underline" ||
                a.type === "strikeout")
          ) as (FreehandAnnotation | HighlightAnnotation)[];

          for (const item of pageDrawingsAndHighlights) {
            let r = 0.86, g = 0.15, b = 0.15; // default red
            if (item.color && item.color.startsWith("#") && item.color.length === 7) {
              r = parseInt(item.color.substring(1, 3), 16) / 255;
              g = parseInt(item.color.substring(3, 5), 16) / 255;
              b = parseInt(item.color.substring(5, 7), 16) / 255;
            } else if (item.color && item.color.includes("250, 204, 21")) {
              r = 250 / 255; g = 204 / 255; b = 21 / 255;
            }
            const opacity = typeof item.opacity === "number" ? item.opacity : (item.type === "highlight" ? 0.4 : 1);

            if (item.points && item.points.length > 1) {
              const strokeThickness = (item.strokeWidth || (item.type === "highlight" ? 20 : 3)) * scaleX;
              for (let i = 0; i < item.points.length - 1; i++) {
                const p1 = item.points[i];
                const p2 = item.points[i + 1];
                const startX = p1.x * scaleX;
                const startY = height - p1.y * scaleY;
                const endX = p2.x * scaleX;
                const endY = height - p2.y * scaleY;

                page.drawLine({
                  start: { x: Math.max(0, startX), y: Math.max(0, startY) },
                  end: { x: Math.max(0, endX), y: Math.max(0, endY) },
                  thickness: strokeThickness,
                  color: rgb(r, g, b),
                  opacity,
                });
              }
            } else if (item.width && item.height) {
              const pdfX = item.x * scaleX;
              const pdfY = height - (item.y + item.height) * scaleY;
              page.drawRectangle({
                x: Math.max(0, pdfX),
                y: Math.max(0, pdfY),
                width: item.width * scaleX,
                height: item.height * scaleY,
                color: rgb(r, g, b),
                opacity,
              });
            }
          }

          // 4. Signatures & Images (Vector preservation with rotation, opacity, and aspect ratio)
          const pageImages = annotations.filter(
            (a) =>
              a.page === pageNum &&
              (a.type === "image" || a.type === "signature")
          ) as (ImageStampAnnotation | SignatureAnnotation)[];
          for (const img of pageImages) {
            const imageBytes = await (await fetch(img.dataUrl)).arrayBuffer();
            const embeddedImg = await pdfDoc
              .embedPng(imageBytes)
              .catch(() => pdfDoc.embedJpg(imageBytes));

            const imgW = img.width * scaleX;
            const imgH = img.height * scaleY;
            const imgPdfX = img.x * scaleX;
            const imgPdfY = height - (img.y + img.height) * scaleY;
            const rotDeg = ((img.rotation || 0) % 360 + 360) % 360;
            const opacity = typeof img.opacity === "number" ? img.opacity : 1;

            if (rotDeg !== 0) {
              const cx = imgPdfX + imgW / 2;
              const cy = imgPdfY + imgH / 2;
              const rad = (rotDeg * Math.PI) / 180;
              const cos = Math.cos(rad);
              const sin = Math.sin(rad);
              const rx = cx - ((imgW / 2) * cos - (imgH / 2) * sin);
              const ry = cy - ((imgW / 2) * sin + (imgH / 2) * cos);

              page.drawImage(embeddedImg, {
                x: rx,
                y: ry,
                width: imgW,
                height: imgH,
                rotate: degrees(-rotDeg),
                opacity,
              });
            } else {
              page.drawImage(embeddedImg, {
                x: Math.max(0, imgPdfX),
                y: Math.max(0, imgPdfY),
                width: imgW,
                height: imgH,
                opacity,
              });
            }
          }

          // 5. Interactive AcroForm Fields
          const form = pdfDoc.getForm();
          const pageForms = annotations.filter(
            (a) => a.page === pageNum && a.type === "form_field"
          ) as FormAnnotation[];
          for (const f of pageForms) {
            const pdfX = f.x * scaleX;
            const pdfY = height - (f.y + f.height) * scaleY;
            try {
              if (f.fieldType === "text") {
                const tf = form.createTextField(`tf_${pageNum}_${f.id}`);
                if (typeof f.value === "string" && f.value) {
                  tf.setText(f.value);
                }
                tf.addToPage(page, {
                  x: Math.max(0, pdfX),
                  y: Math.max(0, pdfY),
                  width: f.width * scaleX,
                  height: f.height * scaleY,
                });
              } else if (f.fieldType === "checkbox") {
                const cb = form.createCheckBox(`cb_${pageNum}_${f.id}`);
                if (f.value === true) {
                  cb.check();
                }
                cb.addToPage(page, {
                  x: Math.max(0, pdfX),
                  y: Math.max(0, pdfY),
                  width: f.width * scaleX,
                  height: f.height * scaleY,
                });
              }
            } catch {
              // Ignore duplicate field names
            }
          }

          // 6. Vector Shapes
          const pageShapes = annotations.filter(
            (a) => a.page === pageNum && a.type === "shape"
          ) as ShapeAnnotation[];
          for (const s of pageShapes) {
            const pdfX = s.x * scaleX;
            const pdfY = height - (s.y + s.height) * scaleY;
            let sr = 0.86, sg = 0.15, sb = 0.15;
            if (s.strokeColor && s.strokeColor.startsWith("#") && s.strokeColor.length === 7) {
              sr = parseInt(s.strokeColor.substring(1, 3), 16) / 255;
              sg = parseInt(s.strokeColor.substring(3, 5), 16) / 255;
              sb = parseInt(s.strokeColor.substring(5, 7), 16) / 255;
            }
            if (s.shapeType === "rectangle") {
              page.drawRectangle({
                x: Math.max(0, pdfX),
                y: Math.max(0, pdfY),
                width: s.width * scaleX,
                height: s.height * scaleY,
                borderColor: rgb(sr, sg, sb),
                borderWidth: s.strokeWidth || 2,
              });
            } else if (s.shapeType === "circle") {
              const radiusX = (s.width * scaleX) / 2;
              const radiusY = (s.height * scaleY) / 2;
              page.drawEllipse({
                x: Math.max(0, pdfX + radiusX),
                y: Math.max(0, pdfY + radiusY),
                xScale: radiusX,
                yScale: radiusY,
                borderColor: rgb(sr, sg, sb),
                borderWidth: s.strokeWidth || 2,
              });
            } else if (s.shapeType === "line" || s.shapeType === "arrow") {
              page.drawLine({
                start: { x: Math.max(0, pdfX), y: Math.max(0, pdfY + (s.height * scaleY) / 2) },
                end: { x: Math.max(0, pdfX + s.width * scaleX), y: Math.max(0, pdfY + (s.height * scaleY) / 2) },
                thickness: s.strokeWidth || 2,
                color: rgb(sr, sg, sb),
              });
            }
          }
        }

        finalPdfBytes = await pdfDoc.save();
      } else {
        finalPdfBytes = await pdfDoc.save();
      }

      const cleanBuffer = finalPdfBytes.buffer.slice(
        finalPdfBytes.byteOffset,
        finalPdfBytes.byteOffset + finalPdfBytes.byteLength
      ) as ArrayBuffer;

      // 1. Maintain single synchronized source of truth for the document buffer
      // Always store an independent slice so web worker transfers cannot detach stored state
      const storedBuffer = cleanBuffer.slice(0);
      setFileBuffer(storedBuffer);
      setLatestModifiedBuffer(storedBuffer);

      // 2. Synchronize File entity
      const effectiveFileName = (documentTitle || file.name).endsWith(".pdf")
        ? (documentTitle || file.name)
        : `${documentTitle || file.name}.pdf`;
      const updatedFile = new File([cleanBuffer.slice(0)], effectiveFileName, {
        type: "application/pdf",
      });
      setFile(updatedFile);

      // 3. Clear pending draft operations (now permanently applied to cleanBuffer)
      setPendingReplacements([]);
      setAnnotations([]);
      setHistoryPast([]);
      setHistoryFuture([]);
      setSelectedItemId(null);
      setInlineEditingId(null);
      inlineEditingIdRef.current = null;
      pendingReplacementsRef.current = [];
      annotationsRef.current = [];

      // 4. Revoke previous blob URL
      if (downloadUrlRef.current) {
        URL.revokeObjectURL(downloadUrlRef.current);
      }

      // 5. Create fresh download URL with cleanBuffer slice
      const blob = new Blob([cleanBuffer.slice(0)], { type: "application/pdf" });
      const url = URL.createObjectURL(blob);
      downloadUrlRef.current = url;
      setDownloadUrl(url);
      setDownloadFileName(effectiveFileName);

      // 6. Reload PDF.js document so the live preview immediately reflects the real modified document
      // CRITICAL: Always pass cleanBuffer.slice(0) because PDF.js transfers the ArrayBuffer to its Web Worker,
      // which detaches any buffer passed into it!
      const pdfjsLib = await import("pdfjs-dist");
      const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(cleanBuffer.slice(0)) });
      const loadedPdf = await loadingTask.promise;
      setPdfJsDoc(loadedPdf);

      setStatusMessage("Changes applied! PDF updated and ready for download.");
    } catch (err: any) {
      setErrorMessage(err.message || "Failed to process and save PDF.");
    } finally {
      setIsProcessing(false);
    }
  };

  // Continue editing modified document without re-uploading
  const handleContinueEditing = () => {
    setSelectedItemId(null);
    setInlineEditingId(null);
    inlineEditingIdRef.current = null;
    setDownloadUrl(null);
  };

  // Reset workspace
  const handleStartOver = () => {
    if (downloadUrlRef.current) {
      URL.revokeObjectURL(downloadUrlRef.current);
      downloadUrlRef.current = null;
    }
    setFile(null);
    setFileBuffer(null);
    setLatestModifiedBuffer(null);
    setPdfJsDoc(null);
    setDownloadUrl(null);
    setDocumentTitle("");
    setDownloadFileName("");
    setPendingReplacements([]);
    setAnnotations([]);
    setHistoryPast([]);
    setHistoryFuture([]);
    setSelectedItemId(null);
    setInlineEditingId(null);
    inlineEditingIdRef.current = null;
    pendingReplacementsRef.current = [];
    annotationsRef.current = [];
  };

  const currentPageReplacements = pendingReplacements.filter((r) => r.page === currentPage);

  return (
    <div className="flex flex-col gap-4 w-full max-w-6xl mx-auto">
      {/* Hidden File Input for Image Upload */}
      <input
        ref={imageInputRef}
        type="file"
        accept="image/png,image/jpeg"
        className="hidden"
        onChange={handleImageFileChange}
      />

      {/* Signature Modal */}
      <SignatureModal
        isOpen={isSignModalOpen}
        onClose={() => setIsSignModalOpen(false)}
        onInsertSignature={handleInsertSignature}
      />

      {/* Processing Screen Modal */}
      <ProcessingScreen
        isOpen={isProcessing || !!errorMessage}
        fileName={documentTitle || file?.name || "document.pdf"}
        statusMessage={statusMessage}
        error={errorMessage}
        onRetry={handleApplyAndSave}
        onCancel={() => {
          setIsProcessing(false);
          setErrorMessage(null);
        }}
      />

      {/* Upload State */}
      {!file && (
        <Dropzone
          onFilesSelected={handleFileSelected}
          accept="application/pdf"
          maxFiles={1}
          maxSizeMB={50}
        />
      )}

      {/* Document Ready Screen (Section 10 Completion Pipeline) */}
      {file && downloadUrl && (
        <DocumentReadyScreen
          fileName={documentTitle || file.name}
          downloadUrl={downloadUrl}
          downloadFileName={downloadFileName}
          pdfBuffer={latestModifiedBuffer || fileBuffer}
          onUpdateDownloadFileName={(name) => {
            setDownloadFileName(name);
            setDocumentTitle(name);
          }}
          onContinueEditing={handleContinueEditing}
          onStartOver={handleStartOver}
          replacementCount={pendingReplacements.length}
          annotationCount={annotations.length}
        />
      )}

      {/* Active Editor Workspace */}
      {file && !downloadUrl && (
        <div className="flex flex-col gap-3 pb-28">
          {/* Top Sticky Editing Toolbar (Sejda Style) */}
          <div className="sticky top-16 z-30 py-2 -mt-1 bg-background/95 dark:bg-zinc-950/95 backdrop-blur-md border-b border-border/40 shadow-xs transition-all">
            <EditorTopToolbar
              documentTitle={documentTitle}
              onUpdateDocumentTitle={(newTitle) => {
                setDocumentTitle(newTitle);
                const clean = newTitle.endsWith(".pdf") ? newTitle : `${newTitle}.pdf`;
                setDownloadFileName(clean);
              }}
              activeTool={activeTool}
              onSelectTool={(tool) => {
                setActiveTool(tool);
                if (tool !== "select") {
                  setSelectedItemId(null);
                  setInlineEditingId(null);
                }
              }}
              canUndo={historyPast.length > 0}
              canRedo={historyFuture.length > 0}
              onUndo={handleUndo}
              onRedo={handleRedo}
              onApplyAndSave={handleApplyAndSave}
              isProcessing={isProcessing}
              onOpenSignModal={() => setIsSignModalOpen(true)}
              onOpenImageUpload={() => imageInputRef.current?.click()}
              pendingCount={pendingReplacements.length + annotations.length}
            />
          </div>

          {/* Scanned Document Alert (Rule 5 Compliance) */}
          {isScannedPage && !isExtractingText && (
            <ScannedDocumentBanner pageNumber={currentPage} />
          )}

          {/* Font Substitution Notice (Rule 4 Compliance) */}
          {fontSubstitutionNotice && (
            <Alert className="border-blue-500/30 bg-blue-500/10 text-blue-900 dark:text-blue-200">
              <Info className="size-4 text-blue-600 dark:text-blue-400" />
              <AlertDescription className="text-xs">{fontSubstitutionNotice}</AlertDescription>
            </Alert>
          )}

          {/* Error Message Alert */}
          {errorMessage && (
            <Alert variant="destructive">
              <AlertCircle className="size-4" />
              <AlertDescription className="text-xs">{errorMessage}</AlertDescription>
            </Alert>
          )}

          {/* PDF Page Canvas Workspace (Neutral Grey Backdrop, Sejda Look & Feel) */}
          <div className="relative isolate z-0 bg-[#3c3e44] dark:bg-zinc-950 p-6 pb-16 rounded-2xl shadow-inner overflow-auto min-h-[680px] flex justify-center items-start">
            <div
              ref={containerRef}
              onClick={handleCanvasClick}
              onPointerDown={handleCanvasPointerDown}
              className="relative bg-white shadow-2xl rounded-sm select-none border border-zinc-400/20"
              style={{
                cursor:
                  activeTool === "select"
                    ? "default"
                    : activeTool === "text"
                    ? "text"
                    : activeTool === "pen" || activeTool === "highlight" || activeTool === "whiteout"
                    ? "crosshair"
                    : "pointer",
              }}
            >
              {/* Active Whiteout Tool Instruction Pill */}
              {activeTool === "whiteout" && (
                <div className="absolute top-3 left-1/2 -translate-x-1/2 z-50 bg-slate-900/90 text-white text-xs px-3 py-1.5 rounded-full shadow-lg flex items-center gap-2 pointer-events-none">
                  <span className="size-2 bg-blue-400 rounded-full animate-pulse" />
                  <span>Click and drag on the page to cover an area. Press <strong>ESC</strong> to cancel.</span>
                </div>
              )}

              {/* Live Whiteout Drawing Preview */}
              {whiteoutDraft && (
                <div
                  className="absolute z-40 border-2 border-dashed border-blue-500 bg-white/90 shadow-md pointer-events-none"
                  style={{
                    left: `${Math.min(whiteoutDraft.startX, whiteoutDraft.currentX)}px`,
                    top: `${Math.min(whiteoutDraft.startY, whiteoutDraft.currentY)}px`,
                    width: `${Math.abs(whiteoutDraft.currentX - whiteoutDraft.startX)}px`,
                    height: `${Math.abs(whiteoutDraft.currentY - whiteoutDraft.startY)}px`,
                  }}
                />
              )}

              {/* PDF.js Render Canvas */}
              <canvas ref={pdfCanvasRef} className="block" />

              {/* Freehand Drawing Canvas (Pen, Highlight, Underline, Strikeout) */}
              <canvas
                ref={drawCanvasRef}
                className="absolute inset-0 z-40"
                style={{
                  pointerEvents:
                    activeTool === "pen" ||
                    activeTool === "highlight" ||
                    activeTool === "underline" ||
                    activeTool === "strikeout"
                      ? "auto"
                      : "none",
                }}
                onMouseDown={startDrawing}
                onMouseMove={draw}
                onMouseUp={stopDrawing}
                onMouseLeave={stopDrawing}
              />

              {/* Vector SVG Layer for Freehand Strokes & Highlights */}
              <svg
                className="absolute inset-0 z-20 pointer-events-none w-full h-full"
                style={{ width: "100%", height: "100%" }}
              >
                {currentPageAnnotations
                  .filter(
                    (a) =>
                      a.type === "freehand" ||
                      a.type === "highlight" ||
                      a.type === "underline" ||
                      a.type === "strikeout"
                  )
                  .map((anno) => {
                    const stroke = anno as FreehandAnnotation | HighlightAnnotation;
                    if (!stroke.points || stroke.points.length === 0) return null;
                    const isSelected = selectedItemId === stroke.id;
                    const pathD = generateSvgPath(stroke.points);
                    return (
                      <path
                        key={stroke.id}
                        d={pathD}
                        fill="none"
                        stroke={stroke.color}
                        strokeWidth={stroke.strokeWidth || (stroke.type === "highlight" ? 20 : 3)}
                        strokeLinecap={stroke.type === "highlight" ? "square" : "round"}
                        strokeLinejoin={stroke.type === "highlight" ? "bevel" : "round"}
                        opacity={stroke.opacity ?? (stroke.type === "highlight" ? 0.4 : 1)}
                        className={`transition-opacity ${
                          activeTool === "select" ? "cursor-pointer" : ""
                        } ${
                          isSelected
                            ? "filter drop-shadow(0 0 3px rgba(59,130,246,0.9))"
                            : "hover:opacity-80"
                        }`}
                        style={{
                          pointerEvents: activeTool === "select" ? "stroke" : "none",
                        }}
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedItemId(stroke.id);
                        }}
                      />
                    );
                  })}
              </svg>

              {/* Selected Stroke/Highlight Bounding Box & Floating Toolbar */}
              {selectedStroke && (
                <div
                  className="absolute z-35 ring-2 ring-blue-500 ring-offset-1 rounded-sm cursor-move pointer-events-auto"
                  style={{
                    left: `${selectedStroke.x - 4}px`,
                    top: `${selectedStroke.y - 4}px`,
                    width: `${Math.max(20, selectedStroke.width + 8)}px`,
                    height: `${Math.max(20, selectedStroke.height + 8)}px`,
                  }}
                  onPointerDown={(e) => handleStrokePointerDown(selectedStroke, e)}
                  onClick={(e) => e.stopPropagation()}
                >
                  {/* Floating Contextual Stroke Toolbar */}
                  <div
                    className="absolute left-1/2 -top-12 -translate-x-1/2 flex items-center gap-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl rounded-xl px-2.5 py-1 z-50 pointer-events-auto"
                    onPointerDown={(e) => e.stopPropagation()}
                  >
                    {/* Stroke Width Toggle */}
                    <button
                      type="button"
                      title={`Stroke Width: ${selectedStroke.strokeWidth || 3}px (Click to cycle)`}
                      className="px-1.5 py-0.5 rounded text-[11px] font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 transition-colors flex items-center gap-1"
                      onClick={(e) => {
                        e.stopPropagation();
                        const currentW = selectedStroke.strokeWidth || 3;
                        const nextW = currentW <= 2 ? 4 : currentW <= 5 ? 8 : currentW <= 12 ? 20 : 2;
                        handleUpdateStroke(selectedStroke.id, { strokeWidth: nextW });
                      }}
                    >
                      <span className="text-[10px] text-slate-400">Width:</span>
                      <span>{selectedStroke.strokeWidth || 3}px</span>
                    </button>

                    <div className="w-px h-4 bg-slate-200 dark:bg-slate-700" />

                    {/* Opacity Toggle */}
                    <button
                      type="button"
                      title={`Opacity: ${Math.round((selectedStroke.opacity ?? 1) * 100)}% (Click to cycle)`}
                      className="px-1.5 py-0.5 rounded text-[11px] font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 transition-colors flex items-center gap-1"
                      onClick={(e) => {
                        e.stopPropagation();
                        const curOp = selectedStroke.opacity ?? (selectedStroke.type === "highlight" ? 0.4 : 1);
                        const nextOp = curOp <= 0.3 ? 0.5 : curOp <= 0.6 ? 0.8 : curOp <= 0.9 ? 1 : 0.25;
                        handleUpdateStroke(selectedStroke.id, { opacity: nextOp });
                      }}
                    >
                      <span className="text-[10px] text-slate-400">Fill:</span>
                      <span>{Math.round((selectedStroke.opacity ?? 1) * 100)}%</span>
                    </button>

                    <div className="w-px h-4 bg-slate-200 dark:bg-slate-700" />

                    {/* Color Palette (Red, Yellow, Blue, Green, Black) */}
                    <div className="flex items-center gap-1">
                      {[
                        { label: "Red", value: "#dc2626" },
                        { label: "Yellow", value: "#facc15" },
                        { label: "Blue", value: "#3b82f6" },
                        { label: "Green", value: "#16a34a" },
                        { label: "Black", value: "#000000" },
                      ].map((col) => (
                        <button
                          key={col.value}
                          type="button"
                          title={col.label}
                          className={`size-4 rounded-full border border-slate-300 transition-transform ${
                            selectedStroke.color === col.value ? "scale-125 ring-2 ring-blue-500" : "hover:scale-110"
                          }`}
                          style={{ backgroundColor: col.value }}
                          onClick={(e) => {
                            e.stopPropagation();
                            handleUpdateStroke(selectedStroke.id, { color: col.value });
                          }}
                        />
                      ))}
                    </div>

                    <div className="w-px h-4 bg-slate-200 dark:bg-slate-700" />

                    {/* Duplicate */}
                    <button
                      type="button"
                      title="Duplicate Stroke"
                      className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 transition-colors"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDuplicateStroke(selectedStroke.id);
                      }}
                    >
                      <Copy className="size-3.5" />
                    </button>

                    {/* Delete */}
                    <button
                      type="button"
                      title="Delete Stroke"
                      className="p-1 rounded hover:bg-red-50 dark:hover:bg-red-950/40 text-red-600 transition-colors"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDeleteAnnotation(selectedStroke.id);
                      }}
                    >
                      <Trash2 className="size-3.5" />
                    </button>
                  </div>
                </div>
              )}

              {/* Dynamic Alignment Guides Overlay (During Sejda-Style Drag) */}
              {alignmentGuides.x !== null && (
                <div
                  className="absolute top-0 bottom-0 pointer-events-none z-40 border-l border-dashed border-blue-500"
                  style={{ left: `${alignmentGuides.x}px` }}
                />
              )}
              {alignmentGuides.y !== null && (
                <div
                  className="absolute left-0 right-0 pointer-events-none z-40 border-t border-dashed border-blue-500"
                  style={{ top: `${alignmentGuides.y}px` }}
                />
              )}

              {/* Contextual Floating Text Toolbar (When Any Text is Selected — Existing or New) */}
              {activeTextItem && (
                <ContextualTextToolbar
                  x={activeTextItem.x}
                  y={activeTextItem.y}
                  itemHeight={activeTextItem.height}
                  fontName={activeTextItem.fontName}
                  fontDisplayName={activeTextItem.fontDisplayName}
                  fontSize={activeTextItem.fontSize}
                  isBold={activeTextItem.isBold}
                  isItalic={activeTextItem.isItalic}
                  isUnderline={activeTextItem.isUnderline}
                  color={activeTextItem.color}
                  onUpdateStyle={handleUpdateSelectedStyle}
                  onStartInlineEdit={() => {
                    setInlineEditingId(activeTextItem.id);
                    if (selectedItem) {
                      const existing = pendingReplacements.find(
                        (r) => r.page === selectedItem.page && r.targetText === selectedItem.text
                      );
                      setInlineDraftText(existing ? existing.replacementText : selectedItem.text);
                      refreshCanvasMasking(selectedItem, pendingReplacements);
                      setTimeout(() => {
                        inlineInputRef.current?.focus();
                      }, 20);
                    } else if (selectedAnnotation) {
                      setInlineDraftText(selectedAnnotation.text);
                      setTimeout(() => {
                        newTextInputRef.current?.focus();
                      }, 20);
                    }
                  }}
                  onRedact={() => {
                    if (activeTextItem.isExisting) {
                      handleRedactSelectedItem();
                    } else {
                      handleDeleteAnnotation(activeTextItem.id);
                    }
                  }}
                  onDuplicate={handleDuplicateSelectedItem}
                  onAddLink={() => setActiveTool("link")}
                  isMoveMode={isMoveMode}
                  onToggleMoveMode={() => setIsMoveMode(!isMoveMode)}
                  onDelete={() => {
                    if (activeTextItem.isExisting) {
                      handleRedactSelectedItem();
                    } else {
                      handleDeleteAnnotation(activeTextItem.id);
                    }
                  }}
                  onClose={() => {
                    setSelectedItemId(null);
                    setInlineEditingId(null);
                  }}
                />
              )}

              {/* Existing PDF Text Bounding Boxes (Hover Highlight, Move Cursor & Natural Inline Editing) */}
              {detectedItems.map((item) => {
                const isSelected = selectedItemId === item.id;
                const isEditing = inlineEditingId === item.id;
                const activeItemExpansion = isEditing ? currentExpansion : null;

                const queuedReq = currentPageReplacements.find(
                  (r) => r.id === item.id || r.targetText === item.text
                );
                const isQueued = !!queuedReq;
                const isRedacted = queuedReq?.replacementText === "";

                // Natural expanding width for editing or committed replacement
                const replacementWidth =
                  queuedReq && !isRedacted
                    ? Math.max(
                        item.width,
                        Math.round(
                          item.width *
                            (queuedReq.replacementText.length / Math.max(item.text.length, 1))
                        )
                      ) + 12
                    : item.width;

                const dynamicWidth = isEditing
                  ? activeItemExpansion
                    ? Math.max(item.width, activeItemExpansion.measuredWidth + 16)
                    : item.width
                  : replacementWidth;

                const itemRenderX = activeDragId === item.id ? item.x + dragDelta.dx : item.x;
                const itemRenderY = activeDragId === item.id ? item.y + dragDelta.dy : item.y;

                return (
                  <div
                    key={item.id}
                    onClick={(e) => handleSelectTextItem(item, e)}
                    onDoubleClick={(e) => handleDoubleClickTextItem(item, e)}
                    onPointerDown={(e) => handleTextPointerDown(item, e)}
                    onPointerMove={(e) => handleTextPointerMove(item, e)}
                    onPointerUp={(e) => handleTextPointerUp(item, e)}
                    title={
                      isEditing
                        ? "Editing text inline (Word-like)"
                        : `Click to edit text: "${item.text}"`
                    }
                    className={`absolute z-20 transition-colors group select-none pointer-events-auto ${
                      isEditing
                        ? "border border-dashed border-blue-500 z-30"
                        : isSelected
                        ? "border border-dashed border-blue-500 bg-blue-50/10 z-20"
                        : isRedacted
                        ? "bg-white border border-rose-500"
                        : isQueued
                        ? "hover:border hover:border-dashed hover:border-blue-400"
                        : "bg-transparent hover:border hover:border-dashed hover:border-blue-400/80 hover:bg-blue-400/5"
                    }`}
                    style={{
                      left: `${itemRenderX}px`,
                      top: `${itemRenderY}px`,
                      width: `${dynamicWidth}px`,
                      minWidth: `${Math.max(item.width, dynamicWidth)}px`,
                      height: `${item.height}px`,
                      cursor: "text",
                    }}
                  >
                    {/* INLINE EDITING OVERLAY (True In-Place Word-Style Text Typing) */}
                    {isEditing ? (
                      <div className="relative flex items-center w-full h-full bg-transparent">
                        <input
                          ref={inlineInputRef}
                          type="text"
                          value={inlineDraftText}
                          onChange={(e) => setInlineDraftText(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              commitInlineEdit(item);
                            } else if (e.key === "Escape") {
                              cancelInlineEdit(item);
                            }
                          }}
                          onBlur={() => {
                            if (isCancellingRef.current) {
                              isCancellingRef.current = false;
                              return;
                            }
                            commitInlineEdit(item);
                          }}
                          className="w-full h-full px-0 py-0 border-none outline-none bg-transparent shadow-none m-0 leading-none select-text"
                          style={{
                            fontFamily: item.fontFamily,
                            fontSize: `${item.fontSize * scale}px`,
                            fontWeight: item.isBold ? "bold" : "normal",
                            fontStyle: item.isItalic ? "italic" : "normal",
                            textDecoration: item.isUnderline ? "underline" : "none",
                            color: item.color || "#000000",
                            caretColor: "#2563eb",
                            height: `${item.height}px`,
                            lineHeight: `${item.height}px`,
                          }}
                        />

                        {/* Actionable Collision Warning: ONLY when text collides with page margin or neighboring item */}
                        {activeItemExpansion?.hasCollision && (
                          <div className="absolute left-0 -bottom-8 z-50 flex items-center gap-2 bg-amber-600 text-white text-[11px] font-medium px-2 py-0.5 rounded shadow-lg whitespace-nowrap animate-in fade-in slide-in-from-top-1">
                            <span>{activeItemExpansion.warningMessage}</span>
                            <button
                              type="button"
                              onClick={() => handleUpdateSelectedStyle({ fontSize: Math.max(6, item.fontSize - 1) })}
                              className="underline hover:text-amber-100 font-bold ml-1 bg-amber-700/60 px-1 py-0.5 rounded text-[10px]"
                            >
                              -1pt
                            </button>
                          </div>
                        )}
                      </div>
                    ) : (
                      <>
                        {/* Display committed replacement text seamlessly in-place without duplicate underlying text */}
                        {isQueued && !isRedacted && (
                          <div
                            className="absolute inset-0 px-0 flex items-center whitespace-nowrap select-none pointer-events-none z-10"
                            style={{
                              fontSize: `${item.fontSize * scale}px`,
                              fontFamily: item.fontFamily,
                              fontWeight: item.isBold ? "bold" : "normal",
                              fontStyle: item.isItalic ? "italic" : "normal",
                              textDecoration: queuedReq?.isUnderline || item.isUnderline ? "underline" : "none",
                              color: queuedReq?.textColor || item.color || "#000000",
                              minWidth: "100%",
                              height: "100%",
                              lineHeight: `${item.height}px`,
                            }}
                          >
                            {queuedReq?.replacementText}
                          </div>
                        )}

                        {/* Redacted indicator */}
                        {isRedacted && (
                          <div className="absolute inset-0 bg-white border border-dashed border-rose-500 text-rose-600 text-[10px] font-bold flex items-center justify-center tracking-wider uppercase z-10">
                            [REDACTED]
                          </div>
                        )}
                      </>
                    )}
                  </div>
                );
              })}

              {/* User Annotations: Text Boxes (Sejda-Style Interactive New Text) */}
              {currentPageAnnotations
                .filter((a) => a.type === "text")
                .map((anno) => {
                  const t = anno as TextAnnotation;
                  const isSelected = selectedItemId === t.id;
                  const isEditing = inlineEditingId === t.id;
                  const renderX = activeDragId === t.id ? t.x + dragDelta.dx : t.x;
                  const renderY = activeDragId === t.id ? t.y + dragDelta.dy : t.y;

                  return (
                    <div
                      key={t.id}
                      onClick={(e) => handleSelectAnnotation(t, e)}
                      onDoubleClick={(e) => handleDoubleClickAnnotation(t, e)}
                      onPointerDown={(e) => handleAnnotationPointerDown(t, e)}
                      onPointerMove={(e) => handleAnnotationPointerMove(t, e)}
                      onPointerUp={(e) => handleAnnotationPointerUp(t, e)}
                      className={`absolute z-30 transition-colors group select-none pointer-events-auto ${
                        isEditing
                          ? "ring-2 ring-blue-500 bg-white shadow-lg p-0 rounded-sm"
                          : isSelected
                          ? "ring-2 ring-blue-500 bg-blue-500/10 border border-blue-500 p-0.5 rounded-sm"
                          : "hover:border-dashed hover:border-blue-500 hover:bg-blue-500/15 border border-transparent p-0.5 rounded-sm"
                      }`}
                      style={{
                        left: `${renderX}px`,
                        top: `${renderY}px`,
                        cursor: isEditing
                          ? "text"
                          : isSelected || isMoveMode
                          ? isDragging
                            ? "grabbing"
                            : "move"
                          : "pointer",
                      }}
                    >
                      {isEditing ? (
                        <input
                          ref={newTextInputRef}
                          type="text"
                          value={inlineDraftText}
                          placeholder="Type text here..."
                          autoFocus
                          onChange={(e) => setInlineDraftText(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              commitAnnotationEdit(t.id);
                            } else if (e.key === "Escape") {
                              cancelAnnotationEdit(t.id);
                            }
                          }}
                          onBlur={() => commitAnnotationEdit(t.id)}
                          className="px-1.5 py-0.5 border border-blue-500 rounded-sm outline-none bg-white text-zinc-900 shadow-sm"
                          style={{
                            fontFamily: t.fontFamily,
                            fontSize: `${t.fontSize * scale}px`,
                            fontWeight: t.isBold ? "bold" : "normal",
                            fontStyle: t.isItalic ? "italic" : "normal",
                            color: t.color || "#000000",
                            minWidth: "140px",
                            width: `${Math.max(140, (inlineDraftText.length + 3) * (t.fontSize * scale * 0.58))}px`,
                            height: `${Math.round(t.fontSize * scale * 1.35)}px`,
                            lineHeight: `${Math.round(t.fontSize * scale * 1.35)}px`,
                          }}
                        />
                      ) : (
                        <div className="flex items-center gap-1">
                          <span
                            style={{
                              color: t.color,
                              fontFamily: t.fontFamily,
                              fontSize: `${t.fontSize * scale}px`,
                              fontWeight: t.isBold ? "bold" : "normal",
                              fontStyle: t.isItalic ? "italic" : "normal",
                              textDecoration: t.isUnderline ? "underline" : "none",
                              lineHeight: `${Math.round(t.fontSize * scale * 1.35)}px`,
                            }}
                          >
                            {t.text || "Click to edit text"}
                          </span>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleDeleteAnnotation(t.id);
                            }}
                            className="text-muted-foreground opacity-0 group-hover:opacity-100 hover:text-destructive text-xs ml-1"
                            title="Delete text"
                          >
                            ✕
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}

              {/* User Annotations: Whiteout (Sejda-Style Direct Manipulation) */}
              {currentPageAnnotations
                .filter((a) => a.type === "whiteout")
                .map((anno) => {
                  const w = anno as WhiteoutAnnotation;
                  const isSelected = selectedItemId === w.id;
                  const opacity = typeof w.opacity === "number" ? w.opacity : 1;
                  const bgColor = w.color || "#FFFFFF";
                  const borderClass =
                    w.borderStyle === "dashed"
                      ? "border border-dashed border-slate-400"
                      : w.borderStyle === "solid"
                      ? "border border-solid border-slate-400"
                      : "border-none";

                  return (
                    <div
                      key={w.id}
                      data-whiteout-id={w.id}
                      data-selected={isSelected}
                      className={`absolute z-35 group select-none transition-shadow ${borderClass} ${
                        isSelected
                          ? "ring-2 ring-blue-500 ring-offset-1 shadow-md cursor-move"
                          : "hover:ring-1 hover:ring-blue-400/60 cursor-pointer shadow-sm"
                      }`}
                      style={{
                        left: `${w.x}px`,
                        top: `${w.y}px`,
                        width: `${w.width}px`,
                        height: `${w.height}px`,
                        backgroundColor: bgColor,
                        opacity: opacity,
                      }}
                      onPointerDown={(e) => handleWhiteoutPointerDown(w, e)}
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedItemId(w.id);
                      }}
                    >
                      {/* Selected Whiteout Controls & 8 Resize Handles */}
                      {isSelected && (
                        <>
                          {/* Floating Contextual Whiteout Toolbar */}
                          <div
                            className="absolute left-1/2 -top-12 -translate-x-1/2 flex items-center gap-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl rounded-xl px-2.5 py-1 z-50 pointer-events-auto"
                            onPointerDown={(e) => e.stopPropagation()}
                          >
                            {/* Border Style Toggle */}
                            <button
                              type="button"
                              title={`Border: ${w.borderStyle === "dashed" ? "Dashed" : w.borderStyle === "solid" ? "Solid" : "None"}`}
                              className="px-1.5 py-0.5 rounded text-[11px] font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 transition-colors flex items-center gap-1"
                              onClick={(e) => {
                                e.stopPropagation();
                                const nextStyle = w.borderStyle === "none" || !w.borderStyle ? "solid" : w.borderStyle === "solid" ? "dashed" : "none";
                                const nextWidth = nextStyle === "none" ? 0 : 1;
                                handleUpdateWhiteout(w.id, { borderStyle: nextStyle, borderWidth: nextWidth });
                              }}
                            >
                              <span className="text-[10px] text-slate-400">Border:</span>
                              <span>{w.borderStyle === "dashed" ? "Dashed" : w.borderStyle === "solid" ? "Solid" : "None"}</span>
                            </button>

                            <div className="w-px h-4 bg-slate-200 dark:bg-slate-700" />

                            {/* Fill Opacity Toggle */}
                            <button
                              type="button"
                              title={`Opacity: ${Math.round(opacity * 100)}% (Click to cycle)`}
                              className="px-1.5 py-0.5 rounded text-[11px] font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 transition-colors flex items-center gap-1"
                              onClick={(e) => {
                                e.stopPropagation();
                                const nextOpacity = opacity <= 0.26 ? 1 : opacity <= 0.51 ? 0.25 : opacity <= 0.76 ? 0.5 : 0.75;
                                handleUpdateWhiteout(w.id, { opacity: nextOpacity });
                              }}
                            >
                              <span className="text-[10px] text-slate-400">Fill:</span>
                              <span>{Math.round(opacity * 100)}%</span>
                            </button>

                            <div className="w-px h-4 bg-slate-200 dark:bg-slate-700" />

                            {/* Color Palette (White, Off-white, Light Gray, Dark) */}
                            <div className="flex items-center gap-1">
                              {[
                                { label: "White", value: "#FFFFFF" },
                                { label: "Off-White", value: "#F8FAFC" },
                                { label: "Light Gray", value: "#E2E8F0" },
                                { label: "Dark", value: "#1E293B" },
                              ].map((col) => (
                                <button
                                  key={col.value}
                                  type="button"
                                  title={col.label}
                                  className={`size-4 rounded-full border border-slate-300 transition-transform ${
                                    (w.color || "#FFFFFF") === col.value ? "scale-125 ring-2 ring-blue-500" : "hover:scale-110"
                                  }`}
                                  style={{ backgroundColor: col.value }}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleUpdateWhiteout(w.id, { color: col.value });
                                  }}
                                />
                              ))}
                            </div>

                            <div className="w-px h-4 bg-slate-200 dark:bg-slate-700" />

                            {/* Duplicate */}
                            <button
                              type="button"
                              title="Duplicate Whiteout"
                              className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 transition-colors"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleDuplicateWhiteout(w.id);
                              }}
                            >
                              <Copy className="size-3.5" />
                            </button>

                            {/* Delete */}
                            <button
                              type="button"
                              title="Delete Whiteout"
                              className="p-1 rounded hover:bg-red-50 dark:hover:bg-red-950/40 text-red-600 transition-colors"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleDeleteAnnotation(w.id);
                              }}
                            >
                              <Trash2 className="size-3.5" />
                            </button>
                          </div>

                          {/* 8 Resize Handles */}
                          {/* Top-Left */}
                          <div
                            className="absolute -top-1.5 -left-1.5 size-2.5 bg-white border-2 border-blue-600 rounded-sm shadow-sm cursor-nwse-resize hover:scale-125 transition-transform z-40"
                            onPointerDown={(e) => handleWhiteoutResizePointerDown(w, "nw", e)}
                          />
                          {/* Top-Center */}
                          <div
                            className="absolute -top-1.5 left-1/2 -translate-x-1/2 size-2.5 bg-white border-2 border-blue-600 rounded-sm shadow-sm cursor-ns-resize hover:scale-125 transition-transform z-40"
                            onPointerDown={(e) => handleWhiteoutResizePointerDown(w, "n", e)}
                          />
                          {/* Top-Right */}
                          <div
                            className="absolute -top-1.5 -right-1.5 size-2.5 bg-white border-2 border-blue-600 rounded-sm shadow-sm cursor-nesw-resize hover:scale-125 transition-transform z-40"
                            onPointerDown={(e) => handleWhiteoutResizePointerDown(w, "ne", e)}
                          />
                          {/* Middle-Right */}
                          <div
                            className="absolute top-1/2 -translate-y-1/2 -right-1.5 size-2.5 bg-white border-2 border-blue-600 rounded-sm shadow-sm cursor-ew-resize hover:scale-125 transition-transform z-40"
                            onPointerDown={(e) => handleWhiteoutResizePointerDown(w, "e", e)}
                          />
                          {/* Bottom-Right */}
                          <div
                            className="absolute -bottom-1.5 -right-1.5 size-2.5 bg-white border-2 border-blue-600 rounded-sm shadow-sm cursor-nwse-resize hover:scale-125 transition-transform z-40"
                            onPointerDown={(e) => handleWhiteoutResizePointerDown(w, "se", e)}
                          />
                          {/* Bottom-Center */}
                          <div
                            className="absolute -bottom-1.5 left-1/2 -translate-x-1/2 size-2.5 bg-white border-2 border-blue-600 rounded-sm shadow-sm cursor-ns-resize hover:scale-125 transition-transform z-40"
                            onPointerDown={(e) => handleWhiteoutResizePointerDown(w, "s", e)}
                          />
                          {/* Bottom-Left */}
                          <div
                            className="absolute -bottom-1.5 -left-1.5 size-2.5 bg-white border-2 border-blue-600 rounded-sm shadow-sm cursor-nesw-resize hover:scale-125 transition-transform z-40"
                            onPointerDown={(e) => handleWhiteoutResizePointerDown(w, "sw", e)}
                          />
                          {/* Middle-Left */}
                          <div
                            className="absolute top-1/2 -translate-y-1/2 -left-1.5 size-2.5 bg-white border-2 border-blue-600 rounded-sm shadow-sm cursor-ew-resize hover:scale-125 transition-transform z-40"
                            onPointerDown={(e) => handleWhiteoutResizePointerDown(w, "w", e)}
                          />
                        </>
                      )}
                    </div>
                  );
                })}

              {/* User Annotations: Shapes */}
              {currentPageAnnotations
                .filter((a) => a.type === "shape")
                .map((anno) => {
                  const s = anno as ShapeAnnotation;
                  return (
                    <div
                      key={s.id}
                      className="absolute z-25 group"
                      style={{
                        left: `${s.x}px`,
                        top: `${s.y}px`,
                        width: `${s.width}px`,
                        height: `${s.height}px`,
                      }}
                    >
                      {s.shapeType === "rectangle" && (
                        <div
                          className="w-full h-full border-2 rounded-sm"
                          style={{ borderColor: s.strokeColor }}
                        />
                      )}
                      {s.shapeType === "circle" && (
                        <div
                          className="w-full h-full border-2 rounded-full"
                          style={{ borderColor: s.strokeColor }}
                        />
                      )}
                      {(s.shapeType === "line" || s.shapeType === "arrow") && (
                        <div
                          className="w-full h-[2px] mt-1"
                          style={{ backgroundColor: s.strokeColor }}
                        />
                      )}
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDeleteAnnotation(s.id);
                        }}
                        className="absolute -top-3 -right-3 size-4 bg-destructive text-white rounded-full text-[9px] flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity"
                      >
                        ✕
                      </button>
                    </div>
                  );
                })}

              {/* User Annotations: Signatures & Image Stamps */}
              {currentPageAnnotations
                .filter((a) => a.type === "signature" || a.type === "image")
                .map((anno) => {
                  const img = anno as SignatureAnnotation | ImageStampAnnotation;
                  const isSelected = selectedItemId === img.id;
                  const rotation = img.rotation || 0;
                  const opacity = typeof img.opacity === "number" ? img.opacity : 1;

                  return (
                    <div
                      key={img.id}
                      data-image-id={img.id}
                      data-selected={isSelected}
                      className={`absolute z-30 group select-none transition-shadow ${
                        isSelected
                          ? "border-2 border-dashed border-blue-500 rounded bg-blue-500/5 shadow-md"
                          : "border border-transparent hover:border-dashed hover:border-blue-400/60 rounded cursor-pointer"
                      }`}
                      style={{
                        left: `${img.x}px`,
                        top: `${img.y}px`,
                        width: `${img.width}px`,
                        height: `${img.height}px`,
                        transform: `rotate(${rotation}deg)`,
                        transformOrigin: "center center",
                        opacity: opacity,
                      }}
                      onPointerDown={(e) => handleImagePointerDown(img, e)}
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedItemId(img.id);
                      }}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={img.dataUrl}
                        alt={img.name || "Image Stamp"}
                        draggable={false}
                        className={`w-full h-full object-contain pointer-events-none select-none ${
                          isSelected ? "cursor-move" : "cursor-pointer"
                        }`}
                        style={{
                          transform: `${img.flipHorizontal ? "scaleX(-1)" : ""} ${img.flipVertical ? "scaleY(-1)" : ""}`.trim() || undefined,
                        }}
                      />

                      {/* Selected Image Controls, Floating Toolbar, & 8 Resize Handles */}
                      {isSelected && (
                        <>
                          {/* Floating Contextual Image Toolbar */}
                          <div
                            className="absolute left-1/2 -top-12 -translate-x-1/2 flex items-center gap-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl rounded-xl px-2 py-1 z-50 pointer-events-auto"
                            style={{ transform: `translateX(-50%) rotate(${-rotation}deg)` }}
                            onPointerDown={(e) => e.stopPropagation()}
                          >
                            <button
                              type="button"
                              title="Rotate Counter-Clockwise (-90°)"
                              className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 transition-colors"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleRotateImage(img.id, -90);
                              }}
                            >
                              <RotateCcw className="size-3.5" />
                            </button>
                            <button
                              type="button"
                              title="Rotate Clockwise (+90°)"
                              className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 transition-colors"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleRotateImage(img.id, 90);
                              }}
                            >
                              <RotateCw className="size-3.5" />
                            </button>
                            <div className="w-px h-4 bg-slate-200 dark:bg-slate-700 mx-0.5" />
                            <button
                              type="button"
                              title={`Opacity: ${Math.round(opacity * 100)}% (Click to cycle)`}
                              className="px-1.5 py-0.5 rounded text-[11px] font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 transition-colors"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleCycleOpacity(img.id);
                              }}
                            >
                              {Math.round(opacity * 100)}%
                            </button>
                            <div className="w-px h-4 bg-slate-200 dark:bg-slate-700 mx-0.5" />
                            <button
                              type="button"
                              title="Duplicate Image"
                              className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 transition-colors"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleDuplicateImage(img.id);
                              }}
                            >
                              <Copy className="size-3.5" />
                            </button>
                            <button
                              type="button"
                              title="Delete Image"
                              className="p-1 rounded hover:bg-red-50 dark:hover:bg-red-950/40 text-red-600 transition-colors"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleDeleteAnnotation(img.id);
                              }}
                            >
                              <Trash2 className="size-3.5" />
                            </button>
                          </div>

                          {/* Rotation Handle (Stem + Circular Knob) */}
                          <div
                            className="absolute left-1/2 -top-6 w-px h-6 bg-blue-500 -translate-x-1/2 pointer-events-none"
                          />
                          <div
                            title="Drag to Rotate (Shift for freeform)"
                            className="absolute left-1/2 -top-8 -translate-x-1/2 size-4 bg-white border-2 border-blue-600 rounded-full shadow-md cursor-grab active:cursor-grabbing hover:scale-125 transition-transform flex items-center justify-center z-40"
                            onPointerDown={(e) => handleRotatePointerDown(img, e)}
                          >
                            <div className="size-1.5 bg-blue-600 rounded-full pointer-events-none" />
                          </div>

                          {/* 8 Resize Handles */}
                          {/* Top-Left */}
                          <div
                            className="absolute -top-1.5 -left-1.5 size-3 bg-white border-2 border-blue-600 rounded-sm shadow-sm cursor-nwse-resize hover:scale-125 transition-transform z-40"
                            onPointerDown={(e) => handleResizePointerDown(img, "nw", e)}
                          />
                          {/* Top-Center */}
                          <div
                            className="absolute -top-1.5 left-1/2 -translate-x-1/2 size-3 bg-white border-2 border-blue-600 rounded-sm shadow-sm cursor-ns-resize hover:scale-125 transition-transform z-40"
                            onPointerDown={(e) => handleResizePointerDown(img, "n", e)}
                          />
                          {/* Top-Right */}
                          <div
                            className="absolute -top-1.5 -right-1.5 size-3 bg-white border-2 border-blue-600 rounded-sm shadow-sm cursor-nesw-resize hover:scale-125 transition-transform z-40"
                            onPointerDown={(e) => handleResizePointerDown(img, "ne", e)}
                          />
                          {/* Middle-Right */}
                          <div
                            className="absolute top-1/2 -translate-y-1/2 -right-1.5 size-3 bg-white border-2 border-blue-600 rounded-sm shadow-sm cursor-ew-resize hover:scale-125 transition-transform z-40"
                            onPointerDown={(e) => handleResizePointerDown(img, "e", e)}
                          />
                          {/* Bottom-Right */}
                          <div
                            className="absolute -bottom-1.5 -right-1.5 size-3 bg-white border-2 border-blue-600 rounded-sm shadow-sm cursor-nwse-resize hover:scale-125 transition-transform z-40"
                            onPointerDown={(e) => handleResizePointerDown(img, "se", e)}
                          />
                          {/* Bottom-Center */}
                          <div
                            className="absolute -bottom-1.5 left-1/2 -translate-x-1/2 size-3 bg-white border-2 border-blue-600 rounded-sm shadow-sm cursor-ns-resize hover:scale-125 transition-transform z-40"
                            onPointerDown={(e) => handleResizePointerDown(img, "s", e)}
                          />
                          {/* Bottom-Left */}
                          <div
                            className="absolute -bottom-1.5 -left-1.5 size-3 bg-white border-2 border-blue-600 rounded-sm shadow-sm cursor-nesw-resize hover:scale-125 transition-transform z-40"
                            onPointerDown={(e) => handleResizePointerDown(img, "sw", e)}
                          />
                          {/* Middle-Left */}
                          <div
                            className="absolute top-1/2 -translate-y-1/2 -left-1.5 size-3 bg-white border-2 border-blue-600 rounded-sm shadow-sm cursor-ew-resize hover:scale-125 transition-transform z-40"
                            onPointerDown={(e) => handleResizePointerDown(img, "w", e)}
                          />
                        </>
                      )}
                    </div>
                  );
                })}

              {/* User Annotations: Hyperlinks */}
              {currentPageAnnotations
                .filter((a) => a.type === "link")
                .map((anno) => {
                  const l = anno as LinkAnnotation;
                  return (
                    <div
                      key={l.id}
                      className="absolute z-25 group border border-blue-500 bg-blue-500/10 px-1 py-0.5 rounded flex items-center gap-1 text-[10px] text-blue-700 dark:text-blue-300"
                      style={{
                        left: `${l.x}px`,
                        top: `${l.y}px`,
                        width: `${l.width}px`,
                        height: `${l.height}px`,
                      }}
                    >
                      <ExternalLink className="size-3 shrink-0" />
                      <span className="truncate">{l.url}</span>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDeleteAnnotation(l.id);
                        }}
                        className="ml-auto text-muted-foreground opacity-0 group-hover:opacity-100 hover:text-destructive"
                      >
                        ✕
                      </button>
                    </div>
                  );
                })}
            </div>
          </div>

          {/* Bottom Floating Workspace Controls (Zoom, Fit, Page Rotate/Insert/Delete) */}
          <WorkspaceControls
            currentPage={currentPage}
            totalPages={totalPages}
            onPageChange={handlePageChange}
            scale={scale}
            onZoomChange={(newScale) => setScale(newScale)}
            onFitWidth={() => setScale(1.4)}
            onFitPage={() => setScale(1.0)}
            onRotatePage={handleRotatePage}
            onInsertBlankPage={handleInsertBlankPage}
            onDeletePage={handleDeletePage}
            fileName={documentTitle || file?.name || ""}
          />

          {/* Queued Replacements & Redactions Pill Summary */}
          {pendingReplacements.length > 0 && (
            <div className="flex flex-col gap-2 bg-muted/40 p-3 rounded-xl border">
              <div className="flex items-center justify-between text-xs font-medium">
                <span className="flex items-center gap-1.5 font-semibold text-foreground">
                  <Sparkles className="size-3.5 text-primary" />
                  Queued Content Stream Edits ({pendingReplacements.length})
                </span>
                <span className="text-[11px] text-muted-foreground">
                  Original text operators will be excised permanently with zero residual bytes
                </span>
              </div>
              <div className="flex flex-wrap gap-2">
                {pendingReplacements.map((req, idx) => (
                  <div
                    key={idx}
                    className={`flex items-center gap-2 py-1 px-2.5 rounded-md border text-xs bg-background shadow-sm ${
                      req.replacementText === ""
                        ? "border-rose-500/40 text-rose-600 bg-rose-500/5"
                        : "border-primary/40 text-foreground"
                    }`}
                  >
                    <span className="text-muted-foreground">P{req.page}:</span>
                    <span className="font-mono line-through text-muted-foreground">
                      &quot;{req.targetText}&quot;
                    </span>
                    <span>➔</span>
                    {req.replacementText === "" ? (
                      <span className="font-semibold text-rose-600 flex items-center gap-1">
                        <ShieldAlert className="size-3" /> [REDACTED]
                      </span>
                    ) : (
                      <span className="font-mono text-primary font-semibold">
                        &quot;{req.replacementText}&quot;
                      </span>
                    )}
                    <button
                      onClick={() =>
                        pushHistory(
                          [...annotations],
                          pendingReplacements.filter((r) => r.id !== req.id)
                        )
                      }
                      className="text-muted-foreground hover:text-destructive ml-1"
                    >
                      <X className="size-3" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Sticky Apply Changes Button (Sejda Style, Fixed Bottom Center) */}
          {!downloadUrl && (
            <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-30 pointer-events-none">
              <div className="pointer-events-auto p-1.5 rounded-full bg-background/85 dark:bg-zinc-900/85 backdrop-blur-md border border-border/60 shadow-2xl transition-all duration-200 hover:scale-[1.03] active:scale-[0.98]">
                <Button
                  onClick={handleApplyAndSave}
                  disabled={isProcessing}
                  size="lg"
                  className="h-11 px-7 text-sm font-semibold rounded-full bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white shadow-lg shadow-emerald-700/25 border border-emerald-500/30 gap-2.5 transition-all cursor-pointer"
                  title="Apply changes and download modified PDF"
                >
                  {isProcessing ? (
                    <Loader2 className="size-4 animate-spin" />
                  ) : (
                    <Download className="size-4" />
                  )}
                  <span>Apply Changes</span>
                  {pendingReplacements.length + annotations.length > 0 && (
                    <span className="ml-1 px-2 py-0.5 rounded-full text-xs bg-white/20 font-mono font-bold">
                      {pendingReplacements.length + annotations.length}
                    </span>
                  )}
                </Button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
