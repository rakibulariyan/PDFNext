"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Clock, ArrowRight, Zap } from "lucide-react";
import { trackEvent } from "@/lib/analytics";

export interface QuotaStatus {
  tool_slug: string;
  tool_name: string;
  tier: string;
  is_unlimited: boolean;
  limit: number | null;
  used: number;
  remaining: number | null;
  allowed: boolean;
  next_available_at: string | null;
  retry_after_seconds: number;
  window_minutes: number;
}

function formatCountdown(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  return [hrs, mins, secs].map((n) => String(n).padStart(2, "0")).join(":");
}

interface UsageLimitModalProps {
  open: boolean;
  quota: QuotaStatus | null;
  onOpenChange: (open: boolean) => void;
  onQuotaReset?: () => void;
}

export function UsageLimitModal({
  open,
  quota,
  onOpenChange,
  onQuotaReset,
}: UsageLimitModalProps) {
  const [secondsLeft, setSecondsLeft] = useState(0);

  useEffect(() => {
    if (open && quota?.tool_slug) {
      trackEvent("free_limit_reached", { tool_slug: quota.tool_slug });
    }
  }, [open, quota?.tool_slug]);

  useEffect(() => {
    if (!quota?.next_available_at) {
      setSecondsLeft(quota?.retry_after_seconds ?? 0);
      return;
    }

    const targetMs = new Date(quota.next_available_at).getTime();
    const update = () => {
      const diff = Math.max(0, Math.ceil((targetMs - Date.now()) / 1000));
      setSecondsLeft(diff);
      if (diff === 0 && onQuotaReset) {
        onQuotaReset();
      }
    };

    update();
    const timer = setInterval(update, 1000);
    return () => clearInterval(timer);
  }, [quota?.next_available_at, quota?.retry_after_seconds, onQuotaReset]);

  if (!quota) return null;

  const limit = quota.limit ?? 4;
  const pct = limit > 0 ? Math.min(100, Math.round((quota.used / limit) * 100)) : 100;
  const nextTimeLabel = quota.next_available_at
    ? new Date(quota.next_available_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
    : null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="w-[calc(100%-2rem)] max-w-[440px] rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white/95 dark:bg-slate-950/95 backdrop-blur-xl shadow-2xl p-6">
        <DialogHeader className="space-y-2 text-center items-center">
          <div className="flex size-12 items-center justify-center rounded-full bg-amber-50 dark:bg-amber-950/50 text-amber-600 dark:text-amber-400">
            <Clock className="size-6" />
          </div>
          <DialogTitle className="text-xl font-semibold text-slate-900 dark:text-white">
            You&apos;ve reached your free limit
          </DialogTitle>
          <DialogDescription className="text-xs leading-relaxed text-muted-foreground">
            You&apos;ve used all {limit} free operations for <strong>{quota.tool_name}</strong>. Your next free operation will become available when the countdown ends.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 mt-2">
          <div className="rounded-xl border border-border bg-muted/40 p-4 space-y-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="text-muted-foreground">{quota.tool_name} usage</span>
              <span className="font-semibold tabular-nums">
                {quota.used} / {limit}
              </span>
            </div>
            <Progress value={pct} className="h-2" />
            <div className="flex items-center justify-between pt-1">
              <span className="text-[11px] text-muted-foreground">Next free slot in</span>
              <span
                className="font-mono text-lg font-bold tabular-nums text-primary"
                aria-live="polite"
              >
                {formatCountdown(secondsLeft)}
              </span>
            </div>
            {nextTimeLabel && (
              <p className="text-[11px] text-muted-foreground text-right">
                Available at {nextTimeLabel}
              </p>
            )}
          </div>

          <div className="flex flex-col gap-2">
            <Button asChild className="w-full h-10 text-xs font-semibold gap-1.5">
              <Link
                href="/pricing"
                onClick={() => {
                  trackEvent("upgrade_clicked", { source: "usage_limit_modal", tool_slug: quota.tool_slug });
                  onOpenChange(false);
                }}
              >
                <Zap className="size-3.5" />
                Upgrade to Pro
                <ArrowRight className="size-3.5" />
              </Link>
            </Button>
            <div className="grid grid-cols-2 gap-2">
              <Button variant="outline" asChild className="h-9 text-xs">
                <Link
                href="/pricing"
                onClick={() => {
                  trackEvent("upgrade_clicked", { source: "usage_limit_modal", tool_slug: quota.tool_slug });
                  onOpenChange(false);
                }}
              >
                  View Plans
                </Link>
              </Button>
              <Button variant="ghost" asChild className="h-9 text-xs">
                <Link href="/tools" onClick={() => onOpenChange(false)}>
                  Other Tools
                </Link>
              </Button>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
