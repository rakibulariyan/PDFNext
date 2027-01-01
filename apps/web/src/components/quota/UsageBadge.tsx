"use client";

import { useCallback, useEffect, useState } from "react";
import { Clock, Zap } from "lucide-react";
import { UsageLimitModal, type QuotaStatus } from "@/components/quota/UsageLimitModal";

export function UsageBadge({ toolSlug }: { toolSlug: string }) {
  const [quota, setQuota] = useState<QuotaStatus | null>(null);
  const [limitOpen, setLimitOpen] = useState(false);

  const loadQuota = useCallback(async () => {
    try {
      const res = await fetch(`/api/v1/quota/tools/${encodeURIComponent(toolSlug)}`, {
        credentials: "include",
      });
      if (!res.ok) return;
      const data: QuotaStatus = await res.json();
      setQuota(data);
    } catch {
      // Non-blocking indicator
    }
  }, [toolSlug]);

  useEffect(() => {
    loadQuota();
    const handler = (ev: Event) => {
      const custom = ev as CustomEvent<{ toolSlug?: string; quota?: QuotaStatus }>;
      if (custom.detail?.toolSlug === toolSlug) {
        if (custom.detail.quota) setQuota(custom.detail.quota);
        else loadQuota();
      }
    };
    window.addEventListener("pdfnext:quota-updated", handler);
    return () => window.removeEventListener("pdfnext:quota-updated", handler);
  }, [toolSlug, loadQuota]);

  if (!quota || quota.is_unlimited || quota.limit === null || quota.remaining === null) {
    return null;
  }

  const label =
    quota.remaining === 0
      ? "Free limit reached"
      : quota.remaining === 1
      ? "1 free use remaining"
      : `${quota.remaining} of ${quota.limit} free uses remaining`;

  return (
    <>
      <button
        type="button"
        onClick={() => quota.remaining === 0 && setLimitOpen(true)}
        className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-medium transition-colors ${
          quota.remaining === 0
            ? "border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 cursor-pointer"
            : "border-border bg-muted/40 text-muted-foreground cursor-default"
        }`}
      >
        {quota.remaining === 0 ? <Clock className="size-3" /> : <Zap className="size-3 text-primary" />}
        <span className="tabular-nums">{label}</span>
      </button>

      <UsageLimitModal
        open={limitOpen}
        quota={quota}
        onOpenChange={setLimitOpen}
        onQuotaReset={loadQuota}
      />
    </>
  );
}
