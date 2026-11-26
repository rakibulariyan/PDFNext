import {
  Merge,
  Scissors,
  LayoutGrid,
  Droplet,
  Image as ImageIcon,
  FileImage,
  FileText,
  Presentation,
  FileSpreadsheet,
  FileCode2,
  ListOrdered,
  FilePenLine,
  Eraser,
  Minimize2,
  Wrench,
  ScanText,
  Lock,
  Unlock,
  type LucideIcon,
} from "lucide-react";

export interface ToolVisualMeta {
  icon: LucideIcon;
  iconBg: string;
  hoverText: string;
  hoverBorder: string;
}

export const TOOL_VISUALS: Record<string, ToolVisualMeta> = {
  "merge-pdf": {
    icon: Merge,
    iconBg: "bg-[#F0523B] dark:bg-red-500",
    hoverText: "group-hover:text-[#F0523B] dark:group-hover:text-red-400",
    hoverBorder: "hover:border-red-300 dark:hover:border-red-500/40",
  },
  "split-pdf": {
    icon: Scissors,
    iconBg: "bg-[#F0523B] dark:bg-orange-500",
    hoverText: "group-hover:text-[#F0523B] dark:group-hover:text-orange-400",
    hoverBorder: "hover:border-orange-300 dark:hover:border-orange-500/40",
  },
  "organize-pages": {
    icon: LayoutGrid,
    iconBg: "bg-[#F0523B] dark:bg-rose-500",
    hoverText: "group-hover:text-[#F0523B] dark:group-hover:text-rose-400",
    hoverBorder: "hover:border-rose-300 dark:hover:border-rose-500/40",
  },
  // Convert to PDF
  "png-to-pdf": {
    icon: ImageIcon,
    iconBg: "bg-[#D97706] dark:bg-amber-600",
    hoverText: "group-hover:text-[#B45309] dark:group-hover:text-amber-400",
    hoverBorder: "hover:border-amber-300 dark:hover:border-amber-500/40",
  },
  "jpg-to-pdf": {
    icon: ImageIcon,
    iconBg: "bg-[#EAB308] dark:bg-amber-500",
    hoverText: "group-hover:text-[#CA8A04] dark:group-hover:text-amber-400",
    hoverBorder: "hover:border-amber-300 dark:hover:border-amber-500/40",
  },
  "word-to-pdf": {
    icon: FileText,
    iconBg: "bg-[#2563EB] dark:bg-blue-600",
    hoverText: "group-hover:text-[#2563EB] dark:group-hover:text-blue-400",
    hoverBorder: "hover:border-blue-300 dark:hover:border-blue-500/40",
  },
  "powerpoint-to-pdf": {
    icon: Presentation,
    iconBg: "bg-[#EA580C] dark:bg-orange-600",
    hoverText: "group-hover:text-[#EA580C] dark:group-hover:text-orange-400",
    hoverBorder: "hover:border-orange-300 dark:hover:border-orange-500/40",
  },
  "excel-to-pdf": {
    icon: FileSpreadsheet,
    iconBg: "bg-[#16A34A] dark:bg-emerald-600",
    hoverText: "group-hover:text-[#16A34A] dark:group-hover:text-emerald-400",
    hoverBorder: "hover:border-emerald-300 dark:hover:border-emerald-500/40",
  },
  "html-to-pdf": {
    icon: FileCode2,
    iconBg: "bg-[#7C3AED] dark:bg-violet-600",
    hoverText: "group-hover:text-[#7C3AED] dark:group-hover:text-violet-400",
    hoverBorder: "hover:border-violet-300 dark:hover:border-violet-500/40",
  },
  // Convert from PDF
  "pdf-to-jpg": {
    icon: FileImage,
    iconBg: "bg-[#EAB308] dark:bg-amber-500",
    hoverText: "group-hover:text-[#CA8A04] dark:group-hover:text-amber-400",
    hoverBorder: "hover:border-amber-300 dark:hover:border-amber-500/40",
  },
  "pdf-to-png": {
    icon: FileImage,
    iconBg: "bg-[#D97706] dark:bg-amber-600",
    hoverText: "group-hover:text-[#B45309] dark:group-hover:text-amber-400",
    hoverBorder: "hover:border-amber-300 dark:hover:border-amber-500/40",
  },
  "pdf-to-word": {
    icon: FileText,
    iconBg: "bg-[#2563EB] dark:bg-blue-600",
    hoverText: "group-hover:text-[#2563EB] dark:group-hover:text-blue-400",
    hoverBorder: "hover:border-blue-300 dark:hover:border-blue-500/40",
  },
  "pdf-to-powerpoint": {
    icon: Presentation,
    iconBg: "bg-[#EA580C] dark:bg-orange-600",
    hoverText: "group-hover:text-[#EA580C] dark:group-hover:text-orange-400",
    hoverBorder: "hover:border-orange-300 dark:hover:border-orange-500/40",
  },
  "pdf-to-excel": {
    icon: FileSpreadsheet,
    iconBg: "bg-[#16A34A] dark:bg-emerald-600",
    hoverText: "group-hover:text-[#16A34A] dark:group-hover:text-emerald-400",
    hoverBorder: "hover:border-emerald-300 dark:hover:border-emerald-500/40",
  },
  // Edit
  "watermark-pdf": {
    icon: Droplet,
    iconBg: "bg-[#9333EA] dark:bg-purple-600",
    hoverText: "group-hover:text-[#9333EA] dark:group-hover:text-purple-400",
    hoverBorder: "hover:border-purple-300 dark:hover:border-purple-500/40",
  },
  "page-numbers": {
    icon: ListOrdered,
    iconBg: "bg-[#9333EA] dark:bg-violet-600",
    hoverText: "group-hover:text-[#9333EA] dark:group-hover:text-violet-400",
    hoverBorder: "hover:border-violet-300 dark:hover:border-violet-500/40",
  },
  "edit-metadata": {
    icon: FilePenLine,
    iconBg: "bg-[#9333EA] dark:bg-purple-500",
    hoverText: "group-hover:text-[#9333EA] dark:group-hover:text-purple-400",
    hoverBorder: "hover:border-purple-300 dark:hover:border-purple-500/40",
  },
  "edit-pdf": {
    icon: Eraser,
    iconBg: "bg-[#2563EB] dark:bg-blue-600",
    hoverText: "group-hover:text-[#2563EB] dark:group-hover:text-blue-400",
    hoverBorder: "hover:border-blue-300 dark:hover:border-blue-500/40",
  },
  // Optimize & Security
  "compress-pdf": {
    icon: Minimize2,
    iconBg: "bg-[#65A30D] dark:bg-emerald-500",
    hoverText: "group-hover:text-[#65A30D] dark:group-hover:text-emerald-400",
    hoverBorder: "hover:border-emerald-300 dark:hover:border-emerald-500/40",
  },
  "repair-pdf": {
    icon: Wrench,
    iconBg: "bg-[#65A30D] dark:bg-emerald-500",
    hoverText: "group-hover:text-[#65A30D] dark:group-hover:text-emerald-400",
    hoverBorder: "hover:border-emerald-300 dark:hover:border-emerald-500/40",
  },
  "ocr-pdf": {
    icon: ScanText,
    iconBg: "bg-[#65A30D] dark:bg-emerald-500",
    hoverText: "group-hover:text-[#65A30D] dark:group-hover:text-emerald-400",
    hoverBorder: "hover:border-emerald-300 dark:hover:border-emerald-500/40",
  },
  "protect-pdf": {
    icon: Lock,
    iconBg: "bg-[#2563EB] dark:bg-blue-500",
    hoverText: "group-hover:text-[#2563EB] dark:group-hover:text-blue-400",
    hoverBorder: "hover:border-blue-300 dark:hover:border-blue-500/40",
  },
  "unlock-pdf": {
    icon: Unlock,
    iconBg: "bg-[#2563EB] dark:bg-blue-500",
    hoverText: "group-hover:text-[#2563EB] dark:group-hover:text-blue-400",
    hoverBorder: "hover:border-blue-300 dark:hover:border-blue-500/40",
  },
};

export const TOOL_CATEGORIES = [
  "All",
  "Organize",
  "Convert",
  "Edit",
  "Optimize",
  "Security",
] as const;
