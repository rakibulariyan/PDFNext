import React from "react";
import { cn } from "@/lib/utils";

export type PdfNextLogoVariant = "full" | "icon";
export type PdfNextLogoTheme = "auto" | "light" | "dark" | "mono";
export type PdfNextLogoSize = "sm" | "md" | "lg";

interface PdfNextLogoProps {
  variant?: PdfNextLogoVariant;
  theme?: PdfNextLogoTheme;
  size?: PdfNextLogoSize;
  className?: string;
  label?: string;
}

const ICON_DIMENSIONS: Record<PdfNextLogoSize, { width: number; height: number }> = {
  sm: { width: 28, height: 28 },
  md: { width: 36, height: 36 },
  lg: { width: 44, height: 44 },
};

const WORDMARK_CLASSES: Record<PdfNextLogoSize, string> = {
  sm: "text-lg",
  md: "text-xl",
  lg: { toString: () => "text-2xl" }.toString(),
};

export function PdfNextIcon({
  size = "md",
  theme = "auto",
  className,
  label = "PDFNext logo mark",
}: {
  size?: PdfNextLogoSize;
  theme?: PdfNextLogoTheme;
  className?: string;
  label?: string;
}) {
  const dims = ICON_DIMENSIONS[size];
  const isMono = theme === "mono";

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 40 40"
      width={dims.width}
      height={dims.height}
      fill="none"
      role="img"
      aria-label={label}
      className={cn("shrink-0 select-none", className)}
    >
      {/* Rounded geometric container */}
      <rect
        x="2"
        y="2"
        width="36"
        height="36"
        rx="10"
        fill={isMono ? "currentColor" : theme === "dark" ? "#0B2545" : "#0866D9"}
        className={
          theme === "auto"
            ? "fill-[#0866D9] dark:fill-[#0B2545] transition-colors"
            : undefined
        }
      />
      {!isMono && theme === "dark" && (
        <rect
          x="2.5"
          y="2.5"
          width="35"
          height="35"
          rx="9.5"
          stroke="#35B8FF"
          strokeOpacity="0.35"
        />
      )}
      {theme === "auto" && (
        <rect
          x="2.5"
          y="2.5"
          width="35"
          height="35"
          rx="9.5"
          stroke="#35B8FF"
          strokeOpacity="0"
          className="dark:stroke-opacity-35"
        />
      )}

      {/* Minimal PDF document silhouette with folded corner */}
      <path
        d="M11 9.5C11 8.67157 11.6716 8 12.5 8H21.5L29 15.5V30.5C29 31.3284 28.3284 32 27.5 32H12.5C11.6716 32 11 31.3284 11 30.5V9.5Z"
        fill={isMono ? "#FFFFFF" : "#FFFFFF"}
        fillOpacity={isMono ? "0.18" : "0.96"}
      />
      {/* Folded corner accent */}
      <path
        d="M21.5 8L29 15.5H23C22.1716 15.5 21.5 14.8284 21.5 14V8Z"
        fill={isMono ? "#FFFFFF" : "#35B8FF"}
        fillOpacity={isMono ? "0.45" : "1"}
      />

      {/* Forward-motion "Next" chevron integrated into document */}
      <path
        d="M15.5 19.25L20.5 23L15.5 26.75"
        stroke={isMono ? "#FFFFFF" : "#0866D9"}
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M21.5 19.25L25.5 23L21.5 26.75"
        stroke={isMono ? "#FFFFFF" : "#35B8FF"}
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function PdfNextLogo({
  variant = "full",
  theme = "auto",
  size = "md",
  className,
  label = "PDFNext",
}: PdfNextLogoProps) {
  if (variant === "icon") {
    return (
      <PdfNextIcon
        size={size}
        theme={theme}
        className={className}
        label={label}
      />
    );
  }

  const pdfTextClass =
    theme === "light"
      ? "text-[#0B2545]"
      : theme === "dark"
        ? "text-white"
        : theme === "mono"
          ? "text-current"
          : "text-[#0B2545] dark:text-white";

  const nextTextClass =
    theme === "light"
      ? "text-[#0866D9]"
      : theme === "dark"
        ? "text-[#35B8FF]"
        : theme === "mono"
          ? "text-current opacity-85"
          : "text-[#0866D9] dark:text-[#35B8FF]";

  return (
    <span
      className={cn(
        "inline-flex items-center gap-2.5 shrink-0 select-none",
        className
      )}
    >
      <PdfNextIcon size={size} theme={theme} label={`${label} icon`} />
      <span
        className={cn(
          "font-bold tracking-tight leading-none whitespace-nowrap",
          WORDMARK_CLASSES[size]
        )}
      >
        <span className={pdfTextClass}>PDF</span>
        <span className={nextTextClass}>Next</span>
      </span>
    </span>
  );
}
