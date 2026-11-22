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
} from "@/lib/pdf-text-editor/types";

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
  const pageDrawings = useRef<Map<number, ImageData>>(new Map());

  // Processing & Export State
  const [isProcessing, setIsProcessing] = useState(false);
  const [statusMessage, setStatusMessage] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [downloadUrl, setDownloadUrl] = useState<string | null>(null);
  const [downloadFileName, setDownloadFileName] = useState("");
  const [latestModifiedBuffer, setLatestModifiedBuffer] = useState<ArrayBuffer | null>(null);

  // DOM Refs
  const pdfCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const inlineInputRef = useRef<HTMLInputElement | null>(null);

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
  }, [historyPast, annotations, pendingReplacements]);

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
  }, [historyFuture, annotations, pendingReplacements]);

  // Global Keyboard Shortcuts (Undo, Redo, Esc, Delete)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // If user is currently typing in an input or textarea, don't hijack keyboard shortcuts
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
        if (inlineEditingId) {
          setInlineEditingId(null);
        } else {
          setSelectedItemId(null);
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [handleUndo, handleRedo, inlineEditingId]);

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
    pageDrawings.current.clear();

    try {
      const buffer = await selected.arrayBuffer();
      setFileBuffer(buffer);
      const doc = await PDFDocument.load(buffer, { ignoreEncryption: true });
      setFile(selected);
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

    pdfJsDoc.getPage(currentPage).then(async (page: any) => {
      if (!isMounted) return;

      const viewport = page.getViewport({ scale });
      const canvas = pdfCanvasRef.current!;
      const context = canvas.getContext("2d")!;
      canvas.width = viewport.width;
      canvas.height = viewport.height;

      const dCanvas = drawCanvasRef.current!;
      dCanvas.width = viewport.width;
      dCanvas.height = viewport.height;
      const dCtx = dCanvas.getContext("2d")!;

      // Restore drawings if any
      const savedData = pageDrawings.current.get(currentPage);
      if (savedData) {
        dCtx.putImageData(savedData, 0, 0);
      } else {
        dCtx.clearRect(0, 0, dCanvas.width, dCanvas.height);
      }

      await page.render({ canvasContext: context, viewport }).promise;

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
  }, [pdfJsDoc, currentPage, scale]);

  // Selected item lookup
  const selectedItem = useMemo(() => {
    if (!selectedItemId) return null;
    return detectedItems.find((item) => item.id === selectedItemId) || null;
  }, [selectedItemId, detectedItems]);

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

  // Save current freehand drawing to memory
  const saveCurrentDrawing = () => {
    if (!drawCanvasRef.current) return;
    const ctx = drawCanvasRef.current.getContext("2d");
    if (ctx) {
      const imgData = ctx.getImageData(
        0,
        0,
        drawCanvasRef.current.width,
        drawCanvasRef.current.height
      );
      pageDrawings.current.set(currentPage, imgData);
    }
  };

  // Page Navigation
  const handlePageChange = (newPage: number) => {
    if (newPage < 1 || newPage > totalPages) return;
    saveCurrentDrawing();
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

  // Text Selection & Inline Editing Triggers
  const handleSelectTextItem = (item: DetectedTextItem, e: React.MouseEvent) => {
    e.stopPropagation();
    setSelectedItemId(item.id);
    const existing = pendingReplacements.find(
      (r) => r.page === item.page && r.targetText === item.text
    );
    setInlineDraftText(existing ? existing.replacementText : item.text);
  };

  const handleDoubleClickTextItem = (item: DetectedTextItem, e: React.MouseEvent) => {
    e.stopPropagation();
    setSelectedItemId(item.id);
    setInlineEditingId(item.id);
    const existing = pendingReplacements.find(
      (r) => r.page === item.page && r.targetText === item.text
    );
    setInlineDraftText(existing ? existing.replacementText : item.text);
    setTimeout(() => {
      inlineInputRef.current?.focus();
      inlineInputRef.current?.select();
    }, 50);
  };

  // Commit Inline Editing Change
  const commitInlineEdit = (item: DetectedTextItem) => {
    if (!pdfCanvasRef.current || !fileBuffer) {
      setInlineEditingId(null);
      return;
    }

    const canvas = pdfCanvasRef.current;
    const pdfX = item.x / scale;
    const pdfY = (canvas.height - (item.y + item.height)) / scale;

    const newReq: TextReplacementRequest = {
      id: item.id,
      page: currentPage,
      targetText: item.text,
      replacementText: inlineDraftText,
      textColor: item.color || "#000000",
      x: Math.max(0, Math.round(pdfX)),
      y: Math.max(0, Math.round(pdfY)),
      fontSize: item.fontSize,
      originalWidth: Math.round(item.width / scale),
      isBold: item.isBold,
      isItalic: item.isItalic,
    };

    const updated = [
      ...pendingReplacements.filter(
        (r) => !(r.page === currentPage && r.targetText === item.text)
      ),
      newReq,
    ];

    pushHistory([...annotations], updated);
    setInlineEditingId(null);
  };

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

    pushHistory([...annotations], updated);
    setSelectedItemId(null);
    setInlineEditingId(null);
  };

  // Update styles of selected text from contextual toolbar
  const handleUpdateSelectedStyle = (updates: {
    fontSize?: number;
    fontFamily?: string;
    isBold?: boolean;
    isItalic?: boolean;
    isUnderline?: boolean;
    color?: string;
  }) => {
    if (!selectedItem) return;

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
  };

  // Duplicate selected text item as a new movable layer
  const handleDuplicateSelectedItem = () => {
    if (!selectedItem) return;
    const newAnno: TextAnnotation = {
      id: `txt_anno_${Date.now()}`,
      type: "text",
      page: currentPage,
      text: inlineDraftText || selectedItem.text,
      x: selectedItem.x + 20,
      y: selectedItem.y + 20,
      fontSize: selectedItem.fontSize,
      fontFamily: selectedItem.fontFamily,
      color: selectedItem.color,
      isBold: selectedItem.isBold,
      isItalic: selectedItem.isItalic,
    };
    pushHistory([...annotations, newAnno], [...pendingReplacements]);
  };

  // Canvas Click (Add Text, Shapes, Links, Whiteout, Form Fields)
  const handleCanvasClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (activeTool === "select") {
      // Clicked on blank space -> deselect
      setSelectedItemId(null);
      setInlineEditingId(null);
      return;
    }

    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.round(e.clientX - rect.left);
    const y = Math.round(e.clientY - rect.top);

    if (activeTool === "text") {
      const newAnno: TextAnnotation = {
        id: `txt_anno_${Date.now()}`,
        type: "text",
        page: currentPage,
        text: "Click to edit text",
        x,
        y,
        fontSize: 16,
        fontFamily: "Helvetica, Arial, sans-serif",
        color: "#000000",
        isBold: false,
        isItalic: false,
      };
      pushHistory([...annotations, newAnno], [...pendingReplacements]);
      setActiveTool("select");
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
      const newWhiteout: WhiteoutAnnotation = {
        id: `whiteout_${Date.now()}`,
        type: "whiteout",
        page: currentPage,
        x,
        y,
        width: 120,
        height: 24,
        isVisualOnly: true,
      };
      pushHistory([...annotations, newWhiteout], [...pendingReplacements]);
      setActiveTool("select");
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
  const startDrawing = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (activeTool !== "pen" && activeTool !== "highlight") return;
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

    if (activeTool === "highlight") {
      ctx.strokeStyle = "rgba(250, 204, 21, 0.4)";
      ctx.lineWidth = 20;
      ctx.lineCap = "square";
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

  // Image Upload handler
  const handleImageFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const uploadedFile = e.target.files?.[0];
    if (!uploadedFile) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const dataUrl = event.target?.result as string;
      const newImg: ImageStampAnnotation = {
        id: `img_${Date.now()}`,
        type: "image",
        page: currentPage,
        dataUrl,
        x: 80,
        y: 80,
        width: 140,
        height: 90,
        name: uploadedFile.name,
      };
      pushHistory([...annotations, newImg], [...pendingReplacements]);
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
      id: `sig_${Date.now()}`,
      type: "signature",
      page: currentPage,
      dataUrl: sig.dataUrl,
      signatureType: sig.signatureType,
      x: 100,
      y: 100,
      width: sig.width,
      height: sig.height,
    };
    pushHistory([...annotations, newSig], [...pendingReplacements]);
  };

  // Delete Annotation
  const handleDeleteAnnotation = (id: string) => {
    pushHistory(
      annotations.filter((a) => a.id !== id),
      [...pendingReplacements]
    );
  };

  // Save & Apply Changes (Genuine Content Stream Surgery + Overlays)
  const handleApplyAndSave = async () => {
    if (!file || !fileBuffer) return;
    saveCurrentDrawing();

    setIsProcessing(true);
    setStatusMessage("Executing content stream surgery and embedding modifications...");
    setFontSubstitutionNotice(null);

    try {
      let activeBuffer = fileBuffer;

      // Stage 1: Genuine Content Stream Surgery for queued text replacements
      if (pendingReplacements.length > 0) {
        setStatusMessage("Excising target text operators and injecting replacement glyphs...");
        const surgeryResult = await exciseAndReplaceContentStreamText(
          activeBuffer,
          pendingReplacements
        );
        activeBuffer = surgeryResult.modifiedBytes.buffer as ArrayBuffer;

        const fontSubstituted = surgeryResult.results.some((r) => r.fontSubstituted);
        if (fontSubstituted) {
          setFontSubstitutionNotice(
            "Original document fonts were preserved for unmodified content. Replacement text was injected using Helvetica-Bold fallback font per licensing constraints."
          );
        }
      }

      // Stage 2: Embed user annotations, shapes, whiteout, signatures
      const hasAnnotations =
        annotations.length > 0 || pageDrawings.current.size > 0;

      let finalPdfBytes: Uint8Array;

      if (hasAnnotations) {
        setStatusMessage("Embedding annotations, signatures, and visual overlays...");
        const pdfDoc = await PDFDocument.load(activeBuffer);
        const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
        const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
        const pages = pdfDoc.getPages();

        for (let pageIdx = 0; pageIdx < pages.length; pageIdx++) {
          const pageNum = pageIdx + 1;
          const page = pages[pageIdx];
          const { width, height } = page.getSize();
          const pageCanvasWidth = pdfCanvasRef.current?.width || width;
          const pageCanvasHeight = pdfCanvasRef.current?.height || height;
          const scaleX = width / pageCanvasWidth;
          const scaleY = height / pageCanvasHeight;

          // 1. Text Annotations
          const pageTexts = annotations.filter(
            (a) => a.page === pageNum && a.type === "text"
          ) as TextAnnotation[];
          for (const t of pageTexts) {
            const pdfX = t.x * scaleX;
            const pdfY = height - t.y * scaleY - t.fontSize;
            page.drawText(t.text, {
              x: Math.max(0, pdfX),
              y: Math.max(0, pdfY),
              size: t.fontSize * (scaleX || 1),
              font: t.isBold ? fontBold : font,
              color: rgb(0, 0, 0),
            });
          }

          // 2. Whiteout rectangles
          const pageWhiteouts = annotations.filter(
            (a) => a.page === pageNum && a.type === "whiteout"
          ) as WhiteoutAnnotation[];
          for (const w of pageWhiteouts) {
            const pdfX = w.x * scaleX;
            const pdfY = height - (w.y + w.height) * scaleY;
            page.drawRectangle({
              x: Math.max(0, pdfX),
              y: Math.max(0, pdfY),
              width: w.width * scaleX,
              height: w.height * scaleY,
              color: rgb(1, 1, 1),
            });
          }

          // 3. Freehand Drawings
          const savedImg = pageDrawings.current.get(pageNum);
          if (savedImg) {
            const offCanvas = document.createElement("canvas");
            offCanvas.width = savedImg.width;
            offCanvas.height = savedImg.height;
            const offCtx = offCanvas.getContext("2d");
            if (offCtx) {
              offCtx.putImageData(savedImg, 0, 0);
              const pngDataUrl = offCanvas.toDataURL("image/png");
              const pngBytes = await (await fetch(pngDataUrl)).arrayBuffer();
              const embeddedPng = await pdfDoc.embedPng(pngBytes);
              page.drawImage(embeddedPng, {
                x: 0,
                y: 0,
                width,
                height,
              });
            }
          }

          // 4. Signatures & Images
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

            const pdfX = img.x * scaleX;
            const pdfY = height - (img.y + img.height) * scaleY;

            page.drawImage(embeddedImg, {
              x: Math.max(0, pdfX),
              y: Math.max(0, pdfY),
              width: img.width * scaleX,
              height: img.height * scaleY,
            });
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
        finalPdfBytes = new Uint8Array(activeBuffer);
      }

      setLatestModifiedBuffer(finalPdfBytes.buffer as ArrayBuffer);
      const blob = new Blob([finalPdfBytes.buffer as ArrayBuffer], {
        type: "application/pdf",
      });
      const url = URL.createObjectURL(blob);
      const baseName = file.name.replace(/\.[^/.]+$/, "");
      setDownloadUrl(url);
      setDownloadFileName(`edited_${baseName}.pdf`);
      setStatusMessage("PDF edited and ready for download!");
    } catch (err: any) {
      setErrorMessage(err.message || "Failed to process and save PDF.");
    } finally {
      setIsProcessing(false);
    }
  };

  // Continue editing modified document without re-uploading
  const handleContinueEditing = async () => {
    if (!latestModifiedBuffer) return;
    setFileBuffer(latestModifiedBuffer);
    setPendingReplacements([]);
    setAnnotations([]);
    setSelectedItemId(null);
    setInlineEditingId(null);
    setDownloadUrl(null);
    pageDrawings.current.clear();

    const pdfjsLib = await import("pdfjs-dist");
    const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(latestModifiedBuffer) });
    const loadedPdf = await loadingTask.promise;
    setPdfJsDoc(loadedPdf);
  };

  // Reset workspace
  const handleStartOver = () => {
    setFile(null);
    setFileBuffer(null);
    setLatestModifiedBuffer(null);
    setPdfJsDoc(null);
    setDownloadUrl(null);
    setPendingReplacements([]);
    setAnnotations([]);
    setSelectedItemId(null);
    setInlineEditingId(null);
    pageDrawings.current.clear();
  };

  const currentPageAnnotations = annotations.filter((a) => a.page === currentPage);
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

      {/* Upload State */}
      {!file && (
        <Dropzone
          onFilesSelected={handleFileSelected}
          accept="application/pdf"
          maxFiles={1}
          maxSizeMB={50}
        />
      )}

      {/* Active Editor Workspace */}
      {file && (
        <div className="flex flex-col gap-3">
          {/* Top Floating Toolbar (Sejda Style) */}
          <EditorTopToolbar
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
          <div className="relative bg-[#3c3e44] dark:bg-zinc-950 p-6 rounded-2xl shadow-inner overflow-auto min-h-[680px] flex justify-center items-start">
            <div
              ref={containerRef}
              onClick={handleCanvasClick}
              className="relative bg-white shadow-2xl rounded-sm select-none border border-zinc-400/20"
              style={{
                cursor:
                  activeTool === "select"
                    ? "default"
                    : activeTool === "text"
                    ? "text"
                    : activeTool === "pen" || activeTool === "highlight"
                    ? "crosshair"
                    : "pointer",
              }}
            >
              {/* PDF.js Render Canvas */}
              <canvas ref={pdfCanvasRef} className="block" />

              {/* Freehand Drawing Canvas (Pen & Highlight) */}
              <canvas
                ref={drawCanvasRef}
                className="absolute inset-0 z-10 pointer-events-auto"
                style={{
                  pointerEvents:
                    activeTool === "pen" || activeTool === "highlight" ? "auto" : "none",
                }}
                onMouseDown={startDrawing}
                onMouseMove={draw}
                onMouseUp={stopDrawing}
                onMouseLeave={stopDrawing}
              />

              {/* Contextual Floating Text Toolbar (When Existing Text is Selected) */}
              {selectedItem && (
                <ContextualTextToolbar
                  x={selectedItem.x}
                  y={selectedItem.y}
                  itemHeight={selectedItem.height}
                  fontName={selectedItem.fontName}
                  fontDisplayName={selectedItem.fontDisplayName}
                  fontSize={selectedItem.fontSize}
                  isBold={selectedItem.isBold}
                  isItalic={selectedItem.isItalic}
                  isUnderline={selectedItem.isUnderline}
                  color={selectedItem.color}
                  onUpdateStyle={handleUpdateSelectedStyle}
                  onStartInlineEdit={() => {
                    setInlineEditingId(selectedItem.id);
                    setTimeout(() => {
                      inlineInputRef.current?.focus();
                      inlineInputRef.current?.select();
                    }, 50);
                  }}
                  onRedact={handleRedactSelectedItem}
                  onDuplicate={handleDuplicateSelectedItem}
                  onDelete={() => {
                    handleRedactSelectedItem();
                  }}
                  onClose={() => {
                    setSelectedItemId(null);
                    setInlineEditingId(null);
                  }}
                />
              )}

              {/* Existing PDF Text Bounding Boxes (Hover Highlight, Selection Outline & Inline Editing) */}
              {detectedItems.map((item) => {
                const isSelected = selectedItemId === item.id;
                const isEditing = inlineEditingId === item.id;
                const activeItemExpansion = isEditing ? currentExpansion : null;
                const dynamicWidth = activeItemExpansion
                  ? Math.max(item.width, activeItemExpansion.measuredWidth + 16)
                  : item.width;

                const queuedReq = currentPageReplacements.find(
                  (r) => r.targetText === item.text
                );
                const isQueued = !!queuedReq;
                const isRedacted = queuedReq?.replacementText === "";

                return (
                  <div
                    key={item.id}
                    onClick={(e) => handleSelectTextItem(item, e)}
                    onDoubleClick={(e) => handleDoubleClickTextItem(item, e)}
                    title={`Click to select, double-click to edit: "${item.text}"`}
                    className={`absolute z-20 transition-all group ${
                      isEditing
                        ? "ring-2 ring-blue-500 bg-white shadow-lg z-30"
                        : isSelected
                        ? "ring-2 ring-primary bg-primary/15 border border-primary"
                        : isRedacted
                        ? "bg-rose-500/20 border border-rose-500"
                        : isQueued
                        ? "bg-emerald-500/20 border border-emerald-500"
                        : "hover:border-dashed hover:border-blue-500 hover:bg-blue-500/10 cursor-pointer"
                    }`}
                    style={{
                      left: `${item.x}px`,
                      top: `${item.y}px`,
                      width: isEditing ? `${dynamicWidth}px` : `${item.width}px`,
                      minWidth: `${item.width}px`,
                      height: `${item.height}px`,
                    }}
                  >
                    {/* INLINE EDITING OVERLAY (Natural Auto-Expanding Text Typing) */}
                    {isEditing ? (
                      <div className="relative flex items-center w-full h-full">
                        <input
                          ref={inlineInputRef}
                          type="text"
                          value={inlineDraftText}
                          onChange={(e) => setInlineDraftText(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              commitInlineEdit(item);
                            } else if (e.key === "Escape") {
                              setInlineEditingId(null);
                            }
                          }}
                          onBlur={() => commitInlineEdit(item)}
                          className="w-full px-1 py-0 border border-blue-500 rounded-sm outline-none bg-white text-zinc-900 font-sans shadow-sm"
                          style={{
                            fontFamily: item.fontFamily,
                            fontSize: `${item.fontSize * scale}px`,
                            fontWeight: item.isBold ? "bold" : "normal",
                            fontStyle: item.isItalic ? "italic" : "normal",
                            color: item.color || "#000000",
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
                        {/* Display queued replacement text over original visual */}
                        {isQueued && !isRedacted && (
                          <div
                            className="absolute inset-0 bg-white/95 px-0.5 flex items-center overflow-hidden whitespace-nowrap text-primary font-semibold"
                            style={{
                              fontSize: `${item.fontSize * scale}px`,
                              fontFamily: item.fontFamily,
                            }}
                          >
                            {queuedReq?.replacementText}
                          </div>
                        )}

                        {/* Redacted indicator */}
                        {isRedacted && (
                          <div className="absolute inset-0 bg-rose-600/90 text-white text-[9px] font-bold flex items-center justify-center tracking-wider uppercase">
                            [REDACTED]
                          </div>
                        )}
                      </>
                    )}
                  </div>
                );
              })}

              {/* User Annotations: Text Boxes */}
              {currentPageAnnotations
                .filter((a) => a.type === "text")
                .map((anno) => {
                  const t = anno as TextAnnotation;
                  return (
                    <div
                      key={t.id}
                      className="absolute z-25 group border border-transparent hover:border-primary/50 p-0.5 rounded"
                      style={{
                        left: `${t.x}px`,
                        top: `${t.y}px`,
                        color: t.color,
                        fontFamily: t.fontFamily,
                        fontSize: `${t.fontSize}px`,
                        fontWeight: t.isBold ? "bold" : "normal",
                        fontStyle: t.isItalic ? "italic" : "normal",
                      }}
                    >
                      <span>{t.text}</span>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDeleteAnnotation(t.id);
                        }}
                        className="ml-1 text-muted-foreground opacity-0 group-hover:opacity-100 hover:text-destructive"
                      >
                        ✕
                      </button>
                    </div>
                  );
                })}

              {/* User Annotations: Whiteout */}
              {currentPageAnnotations
                .filter((a) => a.type === "whiteout")
                .map((anno) => {
                  const w = anno as WhiteoutAnnotation;
                  return (
                    <div
                      key={w.id}
                      className="absolute z-25 bg-white border border-dashed border-zinc-300 shadow-sm group"
                      style={{
                        left: `${w.x}px`,
                        top: `${w.y}px`,
                        width: `${w.width}px`,
                        height: `${w.height}px`,
                      }}
                    >
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDeleteAnnotation(w.id);
                        }}
                        className="absolute -top-3 -right-3 size-4 bg-destructive text-white rounded-full text-[9px] flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity"
                      >
                        ✕
                      </button>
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
                  return (
                    <div
                      key={img.id}
                      className="absolute z-25 group border border-dashed border-primary/40 p-0.5 rounded bg-white/40"
                      style={{
                        left: `${img.x}px`,
                        top: `${img.y}px`,
                        width: `${img.width}px`,
                        height: `${img.height}px`,
                      }}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={img.dataUrl}
                        alt="Stamp"
                        className="w-full h-full object-contain pointer-events-none"
                      />
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDeleteAnnotation(img.id);
                        }}
                        className="absolute -top-3 -right-3 size-4 bg-destructive text-white rounded-full text-[9px] flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity"
                      >
                        ✕
                      </button>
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

          {/* Document Ready Screen (Section 10 Completion Pipeline) */}
          {downloadUrl && (
            <DocumentReadyScreen
              fileName={file.name}
              downloadUrl={downloadUrl}
              downloadFileName={downloadFileName}
              onContinueEditing={handleContinueEditing}
              onStartOver={handleStartOver}
              replacementCount={pendingReplacements.length}
              annotationCount={annotations.length}
            />
          )}
        </div>
      )}
    </div>
  );
}
