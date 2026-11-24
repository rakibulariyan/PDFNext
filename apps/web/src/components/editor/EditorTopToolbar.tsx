"use client";

import React, { useState, useEffect, useRef } from "react";
import {
  Type,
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
  MousePointer2,
  FileText,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { EditorTool } from "@/lib/pdf-text-editor/types";

export interface DropdownMenuItem {
  id: string;
  label: string;
  icon: React.ReactNode;
  description?: string;
  onClick: () => void;
  active?: boolean;
}

interface ToolbarDropdownProps {
  id: string;
  label: string;
  icon: React.ReactNode;
  isActive: boolean;
  isOpen: boolean;
  onToggle: () => void;
  onClose: () => void;
  items: DropdownMenuItem[];
  widthClass?: string;
  title?: string;
}

/**
 * Shared accessible, fully opaque dropdown menu component.
 * Adheres strictly to PDFFlow design tokens:
 * - Solid #FFFFFF background (light) / #18181B (dark)
 * - High contrast text #172033 (light) / #F8FAFC (dark)
 * - Clear border #E2E8F0 (light) / #27272A (dark)
 * - Elevated shadow-xl with 12px border radius
 * - Keyboard navigation and click-outside dismissal
 */
function ToolbarDropdown({
  label,
  icon,
  isActive,
  isOpen,
  onToggle,
  onClose,
  items,
  widthClass = "w-48",
  title,
}: ToolbarDropdownProps) {
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) return;

    const handlePointerDown = (e: MouseEvent | TouchEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        onClose();
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      }
    };

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen, onClose]);

  return (
    <div ref={dropdownRef} className="relative">
      <Button
        variant={isActive ? "default" : "ghost"}
        size="sm"
        onClick={onToggle}
        title={title || label}
        className={`h-8 px-2.5 text-xs gap-1.5 font-medium transition-all ${
          isActive
            ? "bg-primary text-primary-foreground font-semibold shadow-sm"
            : "text-slate-700 dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-zinc-800"
        }`}
        aria-haspopup="true"
        aria-expanded={isOpen}
      >
        {icon}
        <span>{label}</span>
        <ChevronDown
          className={`size-3 ml-0.5 opacity-60 transition-transform duration-150 ${
            isOpen ? "rotate-180" : ""
          }`}
        />
      </Button>

      {isOpen && (
        <div
          role="menu"
          aria-orientation="vertical"
          className={`absolute left-0 top-full mt-1.5 ${widthClass} bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-xl shadow-xl p-1.5 z-50 animate-in fade-in slide-in-from-top-1 duration-150`}
          style={{
            backgroundColor: "var(--tw-dropdown-bg, #FFFFFF)",
            borderColor: "var(--tw-dropdown-border, #E2E8F0)",
            boxShadow: "0 10px 25px -5px rgba(0, 0, 0, 0.15), 0 8px 10px -6px rgba(0, 0, 0, 0.1)",
          }}
        >
          <div className="flex flex-col gap-0.5">
            {items.map((item) => (
              <button
                key={item.id}
                role="menuitem"
                onClick={() => {
                  item.onClick();
                  onClose();
                }}
                className={`w-full text-left px-3 py-2 text-xs font-medium rounded-lg transition-colors flex items-center gap-2.5 outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                  item.active
                    ? "bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 font-semibold"
                    : "text-slate-900 dark:text-zinc-100 hover:bg-slate-100 dark:hover:bg-zinc-800"
                }`}
              >
                <span className="size-4 shrink-0 flex items-center justify-center text-slate-500 dark:text-zinc-400">
                  {item.icon}
                </span>
                <div className="flex flex-col flex-1 leading-tight">
                  <span className="text-[12px] font-medium text-slate-900 dark:text-zinc-100">
                    {item.label}
                  </span>
                  {item.description && (
                    <span className="text-[10px] text-slate-500 dark:text-zinc-400 font-normal mt-0.5">
                      {item.description}
                    </span>
                  )}
                </div>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

interface EditorTopToolbarProps {
  documentTitle?: string;
  onUpdateDocumentTitle?: (title: string) => void;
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
  documentTitle = "",
  onUpdateDocumentTitle,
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
    <div className="relative z-30 flex items-center justify-between gap-2 px-3 py-1.5 bg-white dark:bg-zinc-900 border border-border/80 shadow-md rounded-xl select-none flex-wrap">
      {/* Primary Tools Group */}
      <div className="flex items-center gap-1 flex-wrap">
        {/* Document Filename / Rename Field */}
        {onUpdateDocumentTitle && (
          <div className="flex items-center gap-1.5 px-2.5 py-1 bg-slate-100/90 dark:bg-zinc-800/90 rounded-lg border border-slate-200 dark:border-zinc-700/60 max-w-[200px] sm:max-w-[240px] mr-1">
            <FileText className="size-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
            <input
              type="text"
              value={documentTitle}
              onChange={(e) => onUpdateDocumentTitle(e.target.value)}
              title="Click to rename document"
              placeholder="document.pdf"
              className="text-xs font-medium text-slate-800 dark:text-zinc-100 bg-transparent border-none outline-none w-full truncate focus:ring-1 focus:ring-blue-500 rounded px-0.5"
            />
          </div>
        )}

        {/* 1. Direct Selection Tool */}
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
                : "text-slate-700 dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-zinc-800"
            }`}
            title="Click or double-click existing text on the document to edit inline"
          >
            <MousePointer2 className="size-3.5" />
            <span>Select / Edit Text</span>
          </Button>
        </div>

        {/* 2. Direct Add Text Tool */}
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
                : "text-slate-700 dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-zinc-800"
            }`}
            title="Click anywhere to add a new text box"
          >
            <Type className="size-3.5" />
            <span>Add Text</span>
          </Button>
        </div>

        {/* 3. Link Tool */}
        <div className="relative">
          <Button
            variant={activeTool === "link" ? "default" : "ghost"}
            size="sm"
            onClick={() => {
              onSelectTool("link");
              closeDropdown();
            }}
            className={`h-8 px-2.5 text-xs gap-1.5 ${
              activeTool === "link"
                ? "bg-primary text-primary-foreground font-semibold shadow-sm"
                : "text-slate-700 dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-zinc-800"
            }`}
            title="Create clickable hyperlink box"
          >
            <LinkIcon className="size-3.5" />
            <span>Link</span>
          </Button>
        </div>

        {/* 4. Forms Dropdown (Shared High-Contrast Menu) */}
        <ToolbarDropdown
          id="forms"
          label="Forms"
          icon={<CheckSquare className="size-3.5" />}
          isActive={activeTool.startsWith("form_")}
          isOpen={activeDropdown === "forms"}
          onToggle={() => toggleDropdown("forms")}
          onClose={closeDropdown}
          widthClass="w-52"
          title="Interactive PDF form elements"
          items={[
            {
              id: "form_text",
              label: "Text Field",
              description: "Single-line interactive text box",
              icon: <Type className="size-3.5 text-blue-600 dark:text-blue-400" />,
              active: activeTool === "form_text",
              onClick: () => onSelectTool("form_text"),
            },
            {
              id: "form_checkbox",
              label: "Checkbox",
              description: "Toggleable checkmark box",
              icon: <CheckSquare className="size-3.5 text-emerald-600 dark:text-emerald-400" />,
              active: activeTool === "form_checkbox",
              onClick: () => onSelectTool("form_checkbox"),
            },
            {
              id: "form_radio",
              label: "Radio Button",
              description: "Single-choice circular option",
              icon: <Circle className="size-3.5 text-amber-600 dark:text-amber-400" />,
              active: activeTool === "form_radio",
              onClick: () => onSelectTool("form_radio"),
            },
          ]}
        />

        {/* 5. Images Dropdown (Shared High-Contrast Menu) */}
        <ToolbarDropdown
          id="images"
          label="Images"
          icon={<ImageIcon className="size-3.5" />}
          isActive={false}
          isOpen={activeDropdown === "images"}
          onToggle={() => toggleDropdown("images")}
          onClose={closeDropdown}
          widthClass="w-52"
          title="Upload and place images or stamps"
          items={[
            {
              id: "img_upload",
              label: "Upload Image",
              description: "Place PNG, JPG or stamp on document",
              icon: <ImageIcon className="size-3.5 text-blue-600 dark:text-blue-400" />,
              onClick: onOpenImageUpload,
            },
          ]}
        />

        {/* 6. Sign Dropdown (Shared High-Contrast Menu) */}
        <ToolbarDropdown
          id="sign"
          label="Sign"
          icon={<PenTool className="size-3.5 text-blue-600 dark:text-blue-400" />}
          isActive={false}
          isOpen={activeDropdown === "sign"}
          onToggle={() => toggleDropdown("sign")}
          onClose={closeDropdown}
          widthClass="w-52"
          title="Draw, type or upload digital signature"
          items={[
            {
              id: "sig_modal",
              label: "Add Signature",
              description: "Draw, type or upload signature stamp",
              icon: <PenTool className="size-3.5 text-blue-600 dark:text-blue-400" />,
              onClick: onOpenSignModal,
            },
          ]}
        />

        {/* 7. Whiteout Tool */}
        <div className="relative">
          <Button
            variant={activeTool === "whiteout" ? "default" : "ghost"}
            size="sm"
            onClick={() => {
              onSelectTool("whiteout");
              closeDropdown();
            }}
            className={`h-8 px-2.5 text-xs gap-1.5 ${
              activeTool === "whiteout"
                ? "bg-primary text-primary-foreground font-semibold shadow-sm"
                : "text-slate-700 dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-zinc-800"
            }`}
            title="Visual Whiteout (Covers content visually without permanent stream deletion)"
          >
            <Eraser className="size-3.5" />
            <span>Whiteout</span>
          </Button>
        </div>

        {/* 8. Annotate Dropdown (Shared High-Contrast Menu) */}
        <ToolbarDropdown
          id="annotate"
          label="Annotate"
          icon={<Highlighter className="size-3.5" />}
          isActive={["highlight", "underline", "strikeout", "pen"].includes(activeTool)}
          isOpen={activeDropdown === "annotate"}
          onToggle={() => toggleDropdown("annotate")}
          onClose={closeDropdown}
          widthClass="w-52"
          title="Annotation and markup tools"
          items={[
            {
              id: "highlight",
              label: "Highlight",
              description: "Yellow text highlighter marker",
              icon: <Highlighter className="size-3.5 text-amber-500" />,
              active: activeTool === "highlight",
              onClick: () => onSelectTool("highlight"),
            },
            {
              id: "underline",
              label: "Underline",
              description: "Blue emphasis line under text",
              icon: <UnderlineIcon className="size-3.5 text-blue-500" />,
              active: activeTool === "underline",
              onClick: () => onSelectTool("underline"),
            },
            {
              id: "strikeout",
              label: "Strikeout",
              description: "Red deletion line through text",
              icon: <Strikethrough className="size-3.5 text-rose-500" />,
              active: activeTool === "strikeout",
              onClick: () => onSelectTool("strikeout"),
            },
            {
              id: "pen",
              label: "Freehand Drawing",
              description: "Custom freehand pen sketching",
              icon: <PenTool className="size-3.5 text-emerald-500" />,
              active: activeTool === "pen",
              onClick: () => onSelectTool("pen"),
            },
          ]}
        />

        {/* 9. Shapes Dropdown (Shared High-Contrast Menu) */}
        <ToolbarDropdown
          id="shapes"
          label="Shapes"
          icon={<Square className="size-3.5" />}
          isActive={activeTool.startsWith("shape_")}
          isOpen={activeDropdown === "shapes"}
          onToggle={() => toggleDropdown("shapes")}
          onClose={closeDropdown}
          widthClass="w-48"
          title="Geometric shapes and arrows"
          items={[
            {
              id: "shape_rect",
              label: "Rectangle",
              description: "Bordered rectangular frame",
              icon: <Square className="size-3.5 text-slate-600 dark:text-zinc-300" />,
              active: activeTool === "shape_rect",
              onClick: () => onSelectTool("shape_rect"),
            },
            {
              id: "shape_circle",
              label: "Ellipse / Circle",
              description: "Rounded elliptical boundary",
              icon: <Circle className="size-3.5 text-slate-600 dark:text-zinc-300" />,
              active: activeTool === "shape_circle",
              onClick: () => onSelectTool("shape_circle"),
            },
            {
              id: "shape_line",
              label: "Line",
              description: "Straight line segment",
              icon: <Minus className="size-3.5 text-slate-600 dark:text-zinc-300" />,
              active: activeTool === "shape_line",
              onClick: () => onSelectTool("shape_line"),
            },
            {
              id: "shape_arrow",
              label: "Arrow",
              description: "Directional pointer arrow",
              icon: <ArrowRight className="size-3.5 text-slate-600 dark:text-zinc-300" />,
              active: activeTool === "shape_arrow",
              onClick: () => onSelectTool("shape_arrow"),
            },
          ]}
        />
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
