"use client";

import React, { useEffect } from "react";
import { Loader2, AlertCircle, RefreshCw, X } from "lucide-react";
import { Button } from "@/components/ui/button";

interface ProcessingScreenProps {
  isOpen: boolean;
  fileName: string;
  statusMessage?: string;
  error?: string | null;
  onRetry?: () => void;
  onCancel?: () => void;
}

export function ProcessingScreen({
  isOpen,
  fileName,
  statusMessage = "Executing content stream surgery and embedding modifications...",
  error,
  onRetry,
  onCancel,
}: ProcessingScreenProps) {
  // Prevent background scrolling while processing modal is active
  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "";
    }
    return () => {
      document.body.style.overflow = "";
    };
  }, [isOpen]);

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="processing-heading"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in duration-200"
    >
      <div className="relative w-full max-w-md bg-white dark:bg-surface-container-lowest border border-slate-200 dark:border-white/[0.08] rounded-2xl shadow-2xl p-6 sm:p-8 flex flex-col items-center text-center">
        {/* Error State */}
        {error ? (
          <>
            <div className="size-16 rounded-full bg-rose-500/10 flex items-center justify-center text-rose-600 dark:text-rose-400 mb-4 animate-in zoom-in-95 duration-150">
              <AlertCircle className="size-8" />
            </div>

            <h2 id="processing-heading" className="text-xl font-bold text-foreground">
              Processing Failed
            </h2>

            <p className="text-xs text-rose-600 dark:text-rose-400 mt-2 px-3 py-1.5 rounded-lg bg-rose-500/10 border border-rose-500/20 max-w-full break-words">
              {error}
            </p>

            <p className="text-xs text-muted-foreground mt-2">
              Your edits are safely preserved. You can retry the operation or return to editing.
            </p>

            <div className="flex items-center gap-3 mt-6 w-full">
              {onCancel && (
                <Button
                  variant="outline"
                  onClick={onCancel}
                  className="flex-1 h-10 text-xs font-medium"
                >
                  Back to Editing
                </Button>
              )}
              {onRetry && (
                <Button
                  onClick={onRetry}
                  className="flex-1 h-10 text-xs font-semibold gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white"
                >
                  <RefreshCw className="size-3.5" /> Retry
                </Button>
              )}
            </div>
          </>
        ) : (
          /* Processing State */
          <>
            {/* Clean, quiet precision spinner */}
            <div className="relative size-12 flex items-center justify-center mb-4">
              <Loader2 className="size-8 animate-spin text-primary" />
            </div>

            <h2 id="processing-heading" className="text-lg font-semibold text-foreground tracking-tight">
              Processing document
            </h2>

            <div className="mt-1 flex flex-col items-center">
              <span className="text-xs text-muted-foreground">Preparing document changes</span>
            </div>

            {/* Document Filename Pill */}
            {fileName && (
              <div className="mt-4 px-3 py-1 rounded-md bg-secondary text-foreground font-mono text-[11px] max-w-full truncate border border-border/80 select-none">
                {fileName}
              </div>
            )}

            {/* Real Status Message (Zero Fake Progress) */}
            {statusMessage && (
              <p className="text-[11px] text-muted-foreground mt-3 font-mono">
                {statusMessage}
              </p>
            )}
          </>
        )}
      </div>
    </div>
  );
}
