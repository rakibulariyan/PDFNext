"use client";

import React, { useState, useRef, useEffect } from "react";
import { PenTool, Type, Upload, X, Trash2, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

interface SignatureModalProps {
  isOpen: boolean;
  onClose: () => void;
  onInsertSignature: (signatureData: {
    dataUrl: string;
    signatureType: "draw" | "type" | "upload";
    width: number;
    height: number;
  }) => void;
}

export function SignatureModal({
  isOpen,
  onClose,
  onInsertSignature,
}: SignatureModalProps) {
  const [activeTab, setActiveTab] = useState<"draw" | "type" | "upload">("draw");

  // Draw state
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [isDrawing, setIsDrawing] = useState(false);
  const [hasDrawn, setHasDrawn] = useState(false);

  // Type state
  const [typedName, setTypedName] = useState("John Doe");
  const [selectedFont, setSelectedFont] = useState<string>("cursive");

  // Upload state
  const [uploadedDataUrl, setUploadedDataUrl] = useState<string | null>(null);

  useEffect(() => {
    if (activeTab === "draw" && canvasRef.current) {
      const canvas = canvasRef.current;
      const ctx = canvas.getContext("2d");
      if (ctx) {
        ctx.strokeStyle = "#000000";
        ctx.lineWidth = 2.5;
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
      }
    }
  }, [activeTab]);

  if (!isOpen) return null;

  // Draw canvas events
  const startDrawing = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    ctx.beginPath();
    ctx.moveTo(x, y);
    setIsDrawing(true);
    setHasDrawn(true);
  };

  const draw = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!isDrawing) return;
    const canvas = canvasRef.current;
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
    setIsDrawing(false);
  };

  const clearCanvas = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    setHasDrawn(false);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      setUploadedDataUrl(event.target?.result as string);
    };
    reader.readAsDataURL(file);
  };

  const handleSaveSignature = () => {
    if (activeTab === "draw") {
      const canvas = canvasRef.current;
      if (!canvas || !hasDrawn) return;
      const dataUrl = canvas.toDataURL("image/png");
      onInsertSignature({
        dataUrl,
        signatureType: "draw",
        width: 160,
        height: 70,
      });
      onClose();
    } else if (activeTab === "type") {
      if (!typedName.trim()) return;
      // Render typed text onto an offscreen canvas
      const offCanvas = document.createElement("canvas");
      offCanvas.width = 400;
      offCanvas.height = 160;
      const ctx = offCanvas.getContext("2d");
      if (ctx) {
        ctx.fillStyle = "#000000";
        ctx.font = `italic 42px ${selectedFont}`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(typedName, 200, 80);
      }
      const dataUrl = offCanvas.toDataURL("image/png");
      onInsertSignature({
        dataUrl,
        signatureType: "type",
        width: 180,
        height: 70,
      });
      onClose();
    } else if (activeTab === "upload") {
      if (!uploadedDataUrl) return;
      onInsertSignature({
        dataUrl: uploadedDataUrl,
        signatureType: "upload",
        width: 160,
        height: 80,
      });
      onClose();
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4 animate-in fade-in duration-150">
      <div className="bg-white dark:bg-surface-container-lowest border border-border shadow-2xl rounded-2xl w-full max-w-lg overflow-hidden flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b">
          <div className="flex items-center gap-2">
            <PenTool className="size-5 text-primary" />
            <h3 className="font-semibold text-foreground text-base">Create Signature</h3>
          </div>
          <button
            onClick={onClose}
            className="text-muted-foreground hover:text-foreground rounded-full p-1"
          >
            <X className="size-4" />
          </button>
        </div>

        {/* Tab Switcher */}
        <div className="flex border-b bg-muted/30">
          <button
            onClick={() => setActiveTab("draw")}
            className={`flex-1 py-2.5 text-xs font-semibold flex items-center justify-center gap-2 border-b-2 transition-all ${
              activeTab === "draw"
                ? "border-primary text-primary bg-background"
                : "border-transparent text-muted-foreground hover:text-foreground"
            }`}
          >
            <PenTool className="size-3.5" /> Draw
          </button>
          <button
            onClick={() => setActiveTab("type")}
            className={`flex-1 py-2.5 text-xs font-semibold flex items-center justify-center gap-2 border-b-2 transition-all ${
              activeTab === "type"
                ? "border-primary text-primary bg-background"
                : "border-transparent text-muted-foreground hover:text-foreground"
            }`}
          >
            <Type className="size-3.5" /> Type
          </button>
          <button
            onClick={() => setActiveTab("upload")}
            className={`flex-1 py-2.5 text-xs font-semibold flex items-center justify-center gap-2 border-b-2 transition-all ${
              activeTab === "upload"
                ? "border-primary text-primary bg-background"
                : "border-transparent text-muted-foreground hover:text-foreground"
            }`}
          >
            <Upload className="size-3.5" /> Upload
          </button>
        </div>

        {/* Body Content */}
        <div className="p-6">
          {activeTab === "draw" && (
            <div className="flex flex-col gap-3">
              <div className="relative border-2 border-dashed border-border rounded-xl bg-white overflow-hidden shadow-inner">
                <canvas
                  ref={canvasRef}
                  width={450}
                  height={180}
                  onMouseDown={startDrawing}
                  onMouseMove={draw}
                  onMouseUp={stopDrawing}
                  onMouseLeave={stopDrawing}
                  className="cursor-crosshair w-full h-[180px] touch-none block"
                />
                {!hasDrawn && (
                  <div className="absolute inset-0 pointer-events-none flex items-center justify-center text-xs text-muted-foreground">
                    Sign here using mouse or finger
                  </div>
                )}
              </div>
              <div className="flex justify-end">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={clearCanvas}
                  className="h-7 text-xs text-destructive hover:bg-destructive/10"
                >
                  <Trash2 className="size-3 mr-1" /> Clear
                </Button>
              </div>
            </div>
          )}

          {activeTab === "type" && (
            <div className="flex flex-col gap-4">
              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-medium text-foreground">Your Name:</label>
                <Input
                  value={typedName}
                  onChange={(e) => setTypedName(e.target.value)}
                  placeholder="Enter name"
                  className="h-9 text-sm"
                />
              </div>

              <div className="flex flex-col gap-2">
                <label className="text-xs font-medium text-muted-foreground">Choose Style:</label>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    { label: "Cursive Script", font: "cursive" },
                    { label: "Classic Serif", font: "Georgia, serif" },
                    { label: "Brush Hand", font: "'Brush Script MT', cursive" },
                    { label: "Clean Italic", font: "'Helvetica Neue', sans-serif" },
                  ].map((style) => (
                    <button
                      key={style.font}
                      onClick={() => setSelectedFont(style.font)}
                      className={`p-3 rounded-lg border text-left transition-all ${
                        selectedFont === style.font
                          ? "border-primary bg-primary/5 ring-1 ring-primary"
                          : "border-border hover:bg-muted"
                      }`}
                    >
                      <p
                        className="text-lg italic truncate text-foreground"
                        style={{ fontFamily: style.font }}
                      >
                        {typedName || "Signature"}
                      </p>
                      <span className="text-[10px] text-muted-foreground">{style.label}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {activeTab === "upload" && (
            <div className="flex flex-col items-center justify-center p-6 border-2 border-dashed border-border rounded-xl bg-muted/20 gap-3">
              {uploadedDataUrl ? (
                <div className="flex flex-col items-center gap-3">
                  <div className="max-h-36 max-w-full p-2 bg-white rounded border shadow-sm">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={uploadedDataUrl}
                      alt="Uploaded Signature"
                      className="max-h-28 object-contain"
                    />
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setUploadedDataUrl(null)}
                    className="h-7 text-xs"
                  >
                    Change Image
                  </Button>
                </div>
              ) : (
                <label className="flex flex-col items-center cursor-pointer gap-2 py-4">
                  <Upload className="size-8 text-muted-foreground" />
                  <span className="text-xs font-medium text-foreground">Click to upload signature image</span>
                  <span className="text-[11px] text-muted-foreground">PNG, JPG with transparent or white background</span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg"
                    className="hidden"
                    onChange={handleFileUpload}
                  />
                </label>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2 px-6 py-3 border-t bg-muted/20">
          <Button variant="outline" size="sm" onClick={onClose} className="h-8 text-xs">
            Cancel
          </Button>
          <Button
            size="sm"
            onClick={handleSaveSignature}
            className="h-8 text-xs font-semibold gap-1.5 bg-primary"
          >
            <Check className="size-3.5" /> Insert Signature
          </Button>
        </div>
      </div>
    </div>
  );
}
