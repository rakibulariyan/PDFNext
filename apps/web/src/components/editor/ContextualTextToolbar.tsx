"use client";

import React, { useState } from "react";
import {
  Bold,
  Italic,
  Underline,
  Trash2,
  ShieldAlert,
  Edit3,
  Check,
  X,
  Copy,
  Move,
  ChevronDown,
  Link as LinkIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

interface ContextualTextToolbarProps {
  x: number;
  y: number;
  itemHeight?: number;
  fontName: string;
  fontDisplayName?: string;
  fontSize: number;
  isBold: boolean;
  isItalic: boolean;
  isUnderline?: boolean;
  color: string;
  onUpdateStyle: (updates: {
    fontSize?: number;
    fontFamily?: string;
    fontDisplayName?: string;
    isBold?: boolean;
    isItalic?: boolean;
    isUnderline?: boolean;
    color?: string;
  }) => void;
  onStartInlineEdit: () => void;
  onRedact: () => void;
  onDuplicate?: () => void;
  onAddLink?: () => void;
  isMoveMode?: boolean;
  onToggleMoveMode?: () => void;
  onDelete: () => void;
  onClose: () => void;
}

const PRESET_COLORS = [
  "#000000",
  "#374151",
  "#dc2626",
  "#2563eb",
  "#16a34a",
  "#d97706",
  "#7c3aed",
  "#ffffff",
];

const BASE_FONT_OPTIONS = [
  { label: "Original Font", value: "inherit" },
  { label: "Helvetica / Arial", value: "Helvetica, Arial, sans-serif" },
  { label: "Liberation Sans", value: "Arial, Helvetica, sans-serif" },
  { label: "Inter", value: "Inter, Arial, sans-serif" },
  { label: "Verdana", value: "Verdana, sans-serif" },
  { label: "Times New Roman", value: "'Times New Roman', Times, serif" },
  { label: "Courier New", value: "'Courier New', Courier, monospace" },
  { label: "Georgia", value: "Georgia, serif" },
  { label: "Calibri", value: "Calibri, sans-serif" },
];

export function ContextualTextToolbar({
  x,
  y,
  itemHeight = 20,
  fontName,
  fontDisplayName,
  fontSize,
  isBold,
  isItalic,
  isUnderline,
  color,
  onUpdateStyle,
  onStartInlineEdit,
  onRedact,
  onDuplicate,
  onAddLink,
  isMoveMode = false,
  onToggleMoveMode,
  onDelete,
  onClose,
}: ContextualTextToolbarProps) {
  const [showColorPicker, setShowColorPicker] = useState(false);
  const [showFontPicker, setShowFontPicker] = useState(false);
  const [showLinkInput, setShowLinkInput] = useState(false);
  const [linkUrl, setLinkUrl] = useState("https://");

  // Close open popovers on outside click or Escape
  React.useEffect(() => {
    if (!showColorPicker && !showFontPicker && !showLinkInput) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setShowColorPicker(false);
        setShowFontPicker(false);
        setShowLinkInput(false);
      }
    };

    const handlePointerDown = () => {
      setShowColorPicker(false);
      setShowFontPicker(false);
    };

    document.addEventListener("keydown", handleKeyDown);
    document.addEventListener("mousedown", handlePointerDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("mousedown", handlePointerDown);
    };
  }, [showColorPicker, showFontPicker, showLinkInput]);

  // Position clamping: If close to top page margin (y < 52), reposition below the text
  const topPos = y < 52 ? y + itemHeight + 8 : Math.max(8, y - 46);
  const leftPos = Math.max(8, x);

  // Clean human-readable font label: NEVER expose internal IDs like g_d1_f11
  const displayedFont =
    fontDisplayName ||
    (fontName && /^g_d\d+_f\d+$/i.test(fontName)
      ? "Original Font"
      : fontName.split("+").pop()?.replace(/-(Bold|Italic|Regular)$/i, "") || "Original Font");

  // Include the active detected font in options if not already present
  const fontOptions = React.useMemo(() => {
    if (displayedFont && !BASE_FONT_OPTIONS.some((f) => f.label === displayedFont)) {
      return [{ label: displayedFont, value: "inherit" }, ...BASE_FONT_OPTIONS];
    }
    return BASE_FONT_OPTIONS;
  }, [displayedFont]);

  return (
    <div
      className="absolute z-50 flex items-center gap-1 p-1 bg-zinc-900 text-white rounded-lg shadow-2xl border border-zinc-700 select-none animate-in fade-in zoom-in-95 duration-100"
      style={{
        top: `${topPos}px`,
        left: `${leftPos}px`,
      }}
      onClick={(e) => e.stopPropagation()}
    >
      {/* 1. Bold (Sejda standard control 1) */}
      <button
        onClick={() => onUpdateStyle({ isBold: !isBold })}
        className={`h-7 w-7 rounded flex items-center justify-center transition-colors ${
          isBold ? "bg-blue-600 text-white font-bold shadow-sm" : "text-zinc-400 hover:bg-zinc-800 hover:text-white"
        }`}
        title="Toggle Bold"
      >
        <Bold className="size-3.5" />
      </button>

      {/* 2. Italic (Sejda standard control 2) */}
      <button
        onClick={() => onUpdateStyle({ isItalic: !isItalic })}
        className={`h-7 w-7 rounded flex items-center justify-center transition-colors ${
          isItalic ? "bg-blue-600 text-white shadow-sm" : "text-zinc-400 hover:bg-zinc-800 hover:text-white"
        }`}
        title="Toggle Italic"
      >
        <Italic className="size-3.5" />
      </button>

      {/* Underline */}
      <button
        onClick={() => onUpdateStyle({ isUnderline: !isUnderline })}
        className={`h-7 w-7 rounded flex items-center justify-center transition-colors ${
          isUnderline ? "bg-blue-600 text-white" : "text-zinc-400 hover:bg-zinc-800 hover:text-white"
        }`}
        title="Toggle Underline"
      >
        <Underline className="size-3.5" />
      </button>

      <div className="w-[1px] h-4 bg-zinc-700 mx-0.5" />

      {/* 3. Font Size controls (Sejda standard control 3) */}
      <div className="flex items-center gap-0.5">
        <button
          onClick={() => onUpdateStyle({ fontSize: Math.max(6, fontSize - 1) })}
          className="h-7 w-6 text-xs font-bold rounded hover:bg-zinc-800 text-zinc-300"
          title="Decrease font size (-1pt)"
        >
          -
        </button>
        <span className="text-xs font-mono font-medium w-6 text-center text-zinc-200">
          {Math.round(fontSize)}
        </span>
        <button
          onClick={() => onUpdateStyle({ fontSize: Math.min(96, fontSize + 1) })}
          className="h-7 w-6 text-xs font-bold rounded hover:bg-zinc-800 text-zinc-300"
          title="Increase font size (+1pt)"
        >
          +
        </button>
      </div>

      <div className="w-[1px] h-4 bg-zinc-700 mx-0.5" />

      {/* 4. Font Family Dropdown (Sejda standard control 4) */}
      <div className="relative">
        <button
          onClick={() => {
            setShowFontPicker(!showFontPicker);
            setShowColorPicker(false);
            setShowLinkInput(false);
          }}
          className="h-7 px-2 text-xs font-medium rounded hover:bg-zinc-800 flex items-center gap-1 text-zinc-200 max-w-[130px] truncate"
          title={`Font: ${displayedFont}`}
        >
          <span className="truncate">{displayedFont}</span>
          <ChevronDown className="size-3 opacity-60 shrink-0" />
        </button>

        {showFontPicker && (
          <div className="absolute left-0 top-full mt-1 w-48 bg-zinc-900 border border-zinc-700 rounded-md shadow-2xl py-1 z-50">
            {fontOptions.map((opt) => (
              <button
                key={opt.label}
                onClick={() => {
                  onUpdateStyle({
                    fontFamily: opt.value === "inherit" ? undefined : opt.value,
                    fontDisplayName: opt.label,
                  });
                  setShowFontPicker(false);
                }}
                className={`w-full text-left px-3 py-1.5 text-xs hover:bg-zinc-800 flex items-center justify-between ${
                  displayedFont === opt.label ? "text-blue-400 font-semibold bg-zinc-800/50" : "text-zinc-200"
                }`}
              >
                <span>{opt.label}</span>
                {displayedFont === opt.label && <Check className="size-3 text-blue-400" />}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="w-[1px] h-4 bg-zinc-700 mx-0.5" />

      {/* 5. Color Swatch & Picker (Sejda standard control 5) */}
      <div className="relative">
        <button
          onClick={() => {
            setShowColorPicker(!showColorPicker);
            setShowFontPicker(false);
            setShowLinkInput(false);
          }}
          className="h-7 w-7 rounded flex items-center justify-center hover:bg-zinc-800"
          title="Change text color"
        >
          <div
            className="size-4 rounded-full border border-zinc-600 shadow-sm"
            style={{ backgroundColor: color || "#000000" }}
          />
        </button>

        {showColorPicker && (
          <div className="absolute left-0 top-full mt-1 p-2 bg-zinc-900 border border-zinc-700 rounded-md shadow-2xl z-50 flex flex-col gap-2">
            <div className="grid grid-cols-4 gap-1.5">
              {PRESET_COLORS.map((c) => (
                <button
                  key={c}
                  onClick={() => {
                    onUpdateStyle({ color: c });
                    setShowColorPicker(false);
                  }}
                  className="size-5 rounded border border-zinc-600 hover:scale-110 transition-transform"
                  style={{ backgroundColor: c }}
                />
              ))}
            </div>
            <div className="flex items-center gap-1.5 pt-1 border-t border-zinc-800">
              <span className="text-[10px] text-zinc-400">Custom:</span>
              <Input
                type="color"
                value={color || "#000000"}
                onChange={(e) => onUpdateStyle({ color: e.target.value })}
                className="h-6 w-8 p-0 cursor-pointer bg-transparent border-none"
              />
            </div>
          </div>
        )}
      </div>

      <div className="w-[1px] h-4 bg-zinc-700 mx-0.5" />

      {/* 6. Link Action (Sejda standard control 6) */}
      <div className="relative">
        <Button
          variant="ghost"
          size="sm"
          onClick={() => {
            if (onAddLink) {
              onAddLink();
            } else {
              setShowLinkInput(!showLinkInput);
              setShowColorPicker(false);
              setShowFontPicker(false);
            }
          }}
          className="h-7 px-2 text-xs font-medium gap-1 text-zinc-300 hover:bg-zinc-800 hover:text-white rounded"
          title="Add or edit hyperlink"
        >
          <LinkIcon className="size-3.5" />
          <span>Link</span>
        </Button>

        {showLinkInput && (
          <div className="absolute left-0 top-full mt-1 p-2 bg-zinc-900 border border-zinc-700 rounded-md shadow-2xl z-50 flex items-center gap-2 min-w-[240px]">
            <Input
              type="url"
              value={linkUrl}
              onChange={(e) => setLinkUrl(e.target.value)}
              placeholder="https://example.com"
              className="h-7 text-xs bg-zinc-800 border-zinc-700 text-white"
            />
            <Button
              size="sm"
              onClick={() => {
                setShowLinkInput(false);
              }}
              className="h-7 px-2 text-xs bg-blue-600 hover:bg-blue-700 text-white"
            >
              Set
            </Button>
          </div>
        )}
      </div>

      {/* 7. Move Action Control (Sejda standard control 7) */}
      {onToggleMoveMode && (
        <Button
          variant="ghost"
          size="sm"
          onClick={onToggleMoveMode}
          className={`h-7 px-2 text-xs font-semibold gap-1 rounded transition-colors ${
            isMoveMode
              ? "bg-blue-600 text-white shadow-sm"
              : "text-zinc-300 hover:bg-zinc-800 hover:text-white"
          }`}
          title="Move text object (or drag directly)"
        >
          <Move className="size-3.5" />
          <span>Move</span>
        </Button>
      )}

      {/* 8. Duplicate (Sejda standard control 8) */}
      {onDuplicate && (
        <button
          onClick={onDuplicate}
          className="h-7 w-7 rounded flex items-center justify-center text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800"
          title="Duplicate text block"
        >
          <Copy className="size-3.5" />
        </button>
      )}

      {/* 9. Delete (Sejda standard control 9) */}
      <button
        onClick={onDelete}
        className="h-7 w-7 rounded flex items-center justify-center text-zinc-400 hover:text-rose-400 hover:bg-zinc-800"
        title="Delete text element"
      >
        <Trash2 className="size-3.5" />
      </button>

      <div className="w-[1px] h-4 bg-zinc-700 mx-0.5" />

      {/* Edit Inline Action */}
      <Button
        variant="ghost"
        size="sm"
        onClick={onStartInlineEdit}
        className="h-7 px-2 text-xs font-semibold gap-1 bg-blue-600/30 hover:bg-blue-600/50 text-blue-300 rounded"
        title="Click to edit text inline"
      >
        <Edit3 className="size-3" />
        <span>Edit</span>
      </Button>

      {/* Redact (Rule 6 genuine content stream excision) */}
      <Button
        variant="ghost"
        size="sm"
        onClick={onRedact}
        className="h-7 px-2 text-xs font-medium gap-1 text-rose-400 hover:bg-rose-950/60 hover:text-rose-300 rounded"
        title="Permanently excise text from PDF content stream (Rule 6 Redaction)"
      >
        <ShieldAlert className="size-3" />
        <span>Redact</span>
      </Button>

      <div className="w-[1px] h-4 bg-zinc-700 mx-0.5" />

      {/* Confirm (Done) button */}
      <button
        onClick={onClose}
        className="h-7 w-7 rounded flex items-center justify-center text-emerald-400 hover:bg-emerald-950/60"
        title="Confirm selection"
      >
        <Check className="size-3.5" />
      </button>

      {/* Cancel button */}
      <button
        onClick={onClose}
        className="h-7 w-7 rounded flex items-center justify-center text-zinc-400 hover:bg-zinc-800 hover:text-white"
        title="Cancel"
      >
        <X className="size-3.5" />
      </button>
    </div>
  );
}
