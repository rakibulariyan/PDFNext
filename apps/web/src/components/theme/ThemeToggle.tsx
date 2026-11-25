"use client";

import { Moon, Sun } from "lucide-react";
import { useTheme } from "@/components/theme/ThemeProvider";
import { cn } from "@/lib/utils";

interface ThemeToggleProps {
  className?: string;
  showLabel?: boolean;
}

export function ThemeToggle({ className, showLabel = false }: ThemeToggleProps) {
  const { theme, toggleTheme, mounted } = useTheme();
  const isDark = mounted ? theme === "dark" : false;

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={isDark ? "Switch to Luminous Precision (Light Mode)" : "Switch to Obsidian Kinetic (Dark Mode)"}
      title={isDark ? "Switch to Light Mode" : "Switch to Dark Mode"}
      className={cn(
        "inline-flex items-center justify-center gap-2 rounded-lg border border-border bg-card/80 text-muted-foreground hover:text-foreground hover:bg-accent transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        showLabel ? "h-9 px-3 text-xs font-medium" : "size-9",
        className
      )}
    >
      {isDark ? (
        <>
          <Sun className="size-4 text-amber-400" />
          {showLabel && <span>Light</span>}
        </>
      ) : (
        <>
          <Moon className="size-4 text-slate-700" />
          {showLabel && <span>Dark</span>}
        </>
      )}
    </button>
  );
}
