"use client";

import React, { useState } from "react";
import {
  Type,
  Plus,
  Link as LinkIcon,
  CheckSquare,
  Image as ImageIcon,
  PenTool,
  Eraser,
  Highlighter,
  Underline as UnderlineIcon,
  Strikethrough,
  Square,
  Circle,
  Minus,
  ArrowRight,
  Undo2,
  Redo2,
  Download,
  Loader2,
  ChevronDown,
  Sparkles,
  ShieldAlert,
  MousePointer2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { EditorTool } from "@/lib/pdf-text-editor/types";

interface EditorTopToolbarProps {
  activeTool: EditorTool;
  onSelectTool: (tool: EditorTool) => void;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onApplyAndSave: () => void;
  isProcessing: boolean;
  onOpenSignModal: () => void;
  onOpenImageUpload: () => void;
  pendingCount: number;
}

export function EditorTopToolbar({
  activeTool,
  onSelectTool,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  onApplyAndSave,
  isProcessing,
  onOpenSignModal,
  onOpenImageUpload,
  pendingCount,
}: EditorTopToolbarProps) {
  const [activeDropdown, setActiveDropdown] = useState<string | null>(null);

  const toggleDropdown = (name: string) => {
    setActiveDropdown(activeDropdown === name ? null : name);
  };

  const closeDropdown = () => setActiveDropdown(null);

  return (
    <div className="relative z-30 flex items-center justify-between gap-1 px-3 py-1.5 bg-white dark:bg-zinc-900 border border-border/80 shadow-md rounded-xl select-none flex-wrap">
      {/* Primary Tools Group */}
      <div className="flex items-center gap-1 flex-wrap">
        {/* 1. Text Group */}
        <div className="relative">
          <Button
            variant={activeTool === "select" ? "default" : "ghost"}
            size="sm"
            onClick={() => {
              onSelectTool("select");
              closeDropdown();
            }}
            className={`h-8 px-2.5 text-xs gap-1.5 ${
              activeTool === "select"
                ? "bg-primary text-primary-foreground font-semibold shadow-sm"
                : "text-foreground hover:bg-muted"
            }`}
            title="Click or double-click existing text on the document to edit inline"
          >
            <MousePointer2 className="size-3.5" />
            <span>Select / Edit Text</span>
          </Button>
        </div>

        <div className="relative">
          <Button
            variant={activeTool === "text" ? "default" : "ghost"}
            size="sm"
            onClick={() => {
              onSelectTool("text");
              closeDropdown();
            }}
            className={`h-8 px-2.5 text-xs gap-1.5 ${
              activeTool === "text"
                ? "bg-primary text-primary-foreground font-semibold shadow-sm"
                : "text-foreground hover:bg-muted"
            }`}
            title="Click anywhere to add a new text box"
          >
            <Type className="size-3.5" />
            <span>Add Text</span>
          </Button>
        </div>

        {/* 2. Links */}
        <div className="relative">
          <Button
            variant={activeTool === "link" ? "default" : "ghost"}
            size="sm"
            onClick={() => {
              onSelectTool("link");
              closeDropdown();
            }}
            className={`h-8 px-2.5 text-xs gap-1.5 ${
              activeTool === "link" ? "bg-primary text-primary-foreground" : "text-foreground hover:bg-muted"
            }`}
            title="Create clickable hyperlink box"
          >
            <LinkIcon className="size-3.5" />
            <span>Link</span>
          </Button>
        </div>

        {/* 3. Forms Dropdown */}
        <div className="relative">
          <Button
            variant={activeTool.startsWith("form_") ? "default" : "ghost"}
            size="sm"
            onClick={() => toggleDropdown("forms")}
            className="h-8 px-2 text-xs gap-1"
          >
            <CheckSquare className="size-3.5" />
            <span>Forms</span>
            <ChevronDown className="size-3 ml-0.5 opacity-60" />
          </Button>
          {activeDropdown === "forms" && (
            <div className="absolute left-0 top-full mt-1.5 w-44 bg-popover border border-border rounded-lg shadow-lg py-1 z-50">
              <button
                onClick={() => {
                  onSelectTool("form_text");
                  closeDropdown();
                }}
                className="w-full text-left px-3 py-1.5 text-xs hover:bg-muted flex items-center gap-2"
              >
                <Type className="size-3.5 text-muted-foreground" /> Text Field
              </button>
              <button
                onClick={() => {
                  onSelectTool("form_checkbox");
                  closeDropdown();
                }}
                className="w-full text-left px-3 py-1.5 text-xs hover:bg-muted flex items-center gap-2"
              >
                <CheckSquare className="size-3.5 text-muted-foreground" /> Checkbox
              </button>
              <button
                onClick={() => {
                  onSelectTool("form_radio");
                  closeDropdown();
                }}
                className="w-full text-left px-3 py-1.5 text-xs hover:bg-muted flex items-center gap-2"
              >
                <Circle className="size-3.5 text-muted-foreground" /> Radio Button
              </button>
            </div>
          )}
        </div>

        {/* 4. Images */}
        <div className="relative">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              onOpenImageUpload();
              closeDropdown();
            }}
            className="h-8 px-2.5 text-xs gap-1.5 text-foreground hover:bg-muted"
            title="Upload and place image or stamp"
          >
            <ImageIcon className="size-3.5" />
            <span>Images</span>
          </Button>
        </div>

        {/* 5. Sign (Sejda-style signature) */}
        <div className="relative">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              onOpenSignModal();
              closeDropdown();
            }}
            className="h-8 px-2.5 text-xs gap-1.5 text-foreground hover:bg-muted"
            title="Draw, type or upload signature"
          >
            <PenTool className="size-3.5 text-blue-600 dark:text-blue-400" />
            <span className="font-medium">Sign</span>
          </Button>
        </div>

        {/* 6. Whiteout */}
        <div className="relative">
          <Button
            variant={activeTool === "whiteout" ? "default" : "ghost"}
            size="sm"
            onClick={() => {
              onSelectTool("whiteout");
              closeDropdown();
            }}
            className={`h-8 px-2.5 text-xs gap-1.5 ${
              activeTool === "whiteout" ? "bg-primary text-primary-foreground" : "text-foreground hover:bg-muted"
            }`}
            title="Visual Whiteout (Covers content visually without permanent stream deletion)"
          >
            <Eraser className="size-3.5" />
            <span>Whiteout</span>
          </Button>
        </div>

        {/* 7. Annotate Dropdown */}
        <div className="relative">
          <Button
            variant={
              ["highlight", "underline", "strikeout", "pen"].includes(activeTool)
                ? "default"
                : "ghost"
            }
            size="sm"
            onClick={() => toggleDropdown("annotate")}
            className="h-8 px-2 text-xs gap-1"
          >
            <Highlighter className="size-3.5" />
            <span>Annotate</span>
            <ChevronDown className="size-3 ml-0.5 opacity-60" />
          </Button>
          {activeDropdown === "annotate" && (
            <div className="absolute left-0 top-full mt-1.5 w-40 bg-popover border border-border rounded-lg shadow-lg py-1 z-50">
              <button
                onClick={() => {
                  onSelectTool("highlight");
                  closeDropdown();
                }}
                className="w-full text-left px-3 py-1.5 text-xs hover:bg-muted flex items-center gap-2"
              >
                <Highlighter className="size-3.5 text-amber-500" /> Highlight
              </button>
              <button
                onClick={() => {
                  onSelectTool("underline");
                  closeDropdown();
                }}
                className="w-full text-left px-3 py-1.5 text-xs hover:bg-muted flex items-center gap-2"
              >
                <UnderlineIcon className="size-3.5 text-blue-500" /> Underline
              </button>
              <button
                onClick={() => {
                  onSelectTool("strikeout");
                  closeDropdown();
                }}
                className="w-full text-left px-3 py-1.5 text-xs hover:bg-muted flex items-center gap-2"
              >
                <Strikethrough className="size-3.5 text-rose-500" /> Strikeout
              </button>
              <button
                onClick={() => {
                  onSelectTool("pen");
                  closeDropdown();
                }}
                className="w-full text-left px-3 py-1.5 text-xs hover:bg-muted flex items-center gap-2"
              >
                <PenTool className="size-3.5 text-emerald-500" /> Freehand Drawing
              </button>
            </div>
          )}
        </div>

        {/* 8. Shapes Dropdown */}
        <div className="relative">
          <Button
            variant={activeTool.startsWith("shape_") ? "default" : "ghost"}
            size="sm"
            onClick={() => toggleDropdown("shapes")}
            className="h-8 px-2 text-xs gap-1"
          >
            <Square className="size-3.5" />
            <span>Shapes</span>
            <ChevronDown className="size-3 ml-0.5 opacity-60" />
          </Button>
          {activeDropdown === "shapes" && (
            <div className="absolute left-0 top-full mt-1.5 w-36 bg-popover border border-border rounded-lg shadow-lg py-1 z-50">
              <button
                onClick={() => {
                  onSelectTool("shape_rect");
                  closeDropdown();
                }}
                className="w-full text-left px-3 py-1.5 text-xs hover:bg-muted flex items-center gap-2"
              >
                <Square className="size-3.5" /> Rectangle
              </button>
              <button
                onClick={() => {
                  onSelectTool("shape_circle");
                  closeDropdown();
                }}
                className="w-full text-left px-3 py-1.5 text-xs hover:bg-muted flex items-center gap-2"
              >
                <Circle className="size-3.5" /> Ellipse / Circle
              </button>
              <button
                onClick={() => {
                  onSelectTool("shape_line");
                  closeDropdown();
                }}
                className="w-full text-left px-3 py-1.5 text-xs hover:bg-muted flex items-center gap-2"
              >
                <Minus className="size-3.5" /> Line
              </button>
              <button
                onClick={() => {
                  onSelectTool("shape_arrow");
                  closeDropdown();
                }}
                className="w-full text-left px-3 py-1.5 text-xs hover:bg-muted flex items-center gap-2"
              >
                <ArrowRight className="size-3.5" /> Arrow
              </button>
            </div>
          )}
        </div>
      </div>

      {/* History & Primary Action Group */}
      <div className="flex items-center gap-2 ml-auto">
        <div className="flex items-center border rounded-lg overflow-hidden bg-muted/40">
          <Button
            variant="ghost"
            size="sm"
            onClick={onUndo}
            disabled={!canUndo}
            className="h-8 px-2.5 text-xs rounded-none border-r hover:bg-muted disabled:opacity-30"
            title="Undo (Ctrl+Z)"
          >
            <Undo2 className="size-3.5" />
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={onRedo}
            disabled={!canRedo}
            className="h-8 px-2.5 text-xs rounded-none hover:bg-muted disabled:opacity-30"
            title="Redo (Ctrl+Shift+Z)"
          >
            <Redo2 className="size-3.5" />
          </Button>
        </div>

        {/* Apply & Download */}
        <Button
          onClick={onApplyAndSave}
          disabled={isProcessing}
          size="sm"
          className="h-8 px-3.5 text-xs font-semibold gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm transition-all"
        >
          {isProcessing ? (
            <Loader2 className="size-3.5 animate-spin" />
          ) : (
            <Download className="size-3.5" />
          )}
          <span>Apply Changes</span>
          {pendingCount > 0 && (
            <span className="ml-1 px-1.5 py-0.2 rounded-full text-[10px] bg-white/20 font-mono">
              {pendingCount}
            </span>
          )}
        </Button>
      </div>
    </div>
  );
}
