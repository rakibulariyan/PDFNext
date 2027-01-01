"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { toast } from "sonner";
import { Check, Clock, Copy, Gift, Sparkles, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PdfNextLogo } from "@/components/brand/PdfNextLogo";

interface ActiveCampaign {
  id: string;
  name: string;
  campaign_type: string;
  headline: string;
  description?: string | null;
  discount_label?: string | null;
  cta_text: string;
  cta_url: string;
  terms_text?: string | null;
  coupon_code?: string | null;
  trigger_type: string;
  trigger_delay_seconds: number;
  trigger_page_count?: number;
  max_impressions_per_session: number;
  dismissal_cooldown_hours: number;
  expires_at?: string | null;
}

const SESSION_SHOWN_KEY = "pdfnext_promo_shown_session";
const SESSION_PAGES_KEY = "pdfnext_promo_pages_visited";
const FIRST_SEEN_KEY = "pdfnext_first_seen_at";

function getCooldownKey(campaignId: string) {
  return `pdfnext_promo_dismissed_${campaignId}`;
}

function formatExpiryCountdown(expiresAt: string): string | null {
  const diffSec = Math.floor((new Date(expiresAt).getTime() - Date.now()) / 1000);
  if (diffSec <= 0) return null;
  const hrs = Math.floor(diffSec / 3600);
  const mins = Math.floor((diffSec % 3600) / 60);
  const secs = diffSec % 60;
  return [hrs, mins, secs].map((n) => String(n).padStart(2, "0")).join(":");
}

export function MarketingPopupManager() {
  const pathname = usePathname();
  const [campaign, setCampaign] = useState<ActiveCampaign | null>(null);
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [claiming, setClaiming] = useState(false);
  const [expiryLabel, setExpiryLabel] = useState<string | null>(null);
  const activeSecondsRef = useRef(0);
  const candidatesRef = useRef<ActiveCampaign[]>([]);

  const showCampaign = useCallback((candidate: ActiveCampaign) => {
    if (typeof window === "undefined") return;
    if (sessionStorage.getItem(SESSION_SHOWN_KEY)) return;
    if (document.querySelector('[role="dialog"]')) return;

    sessionStorage.setItem(SESSION_SHOWN_KEY, "1");
    setCampaign(candidate);
    setOpen(true);
    fetch("/api/v1/marketing/events", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ campaign_id: candidate.id, event_type: "impression" }),
    }).catch(() => {});
  }, []);

  // Load eligible campaigns and track page views + returning visitor
  useEffect(() => {
    if (
      !pathname ||
      pathname.startsWith("/admin") ||
      pathname.startsWith("/login") ||
      pathname.startsWith("/register")
    ) {
      return;
    }

    if (typeof window === "undefined") return;
    if (sessionStorage.getItem(SESSION_SHOWN_KEY)) return;

    // First-seen timestamp for returning_visitor trigger
    const firstSeenRaw = localStorage.getItem(FIRST_SEEN_KEY);
    if (!firstSeenRaw) {
      localStorage.setItem(FIRST_SEEN_KEY, String(Date.now()));
    }
    const isReturning = firstSeenRaw
      ? Date.now() - Number(firstSeenRaw) > 24 * 3600 * 1000
      : false;

    // Session page count for page_count trigger
    const rawPages = sessionStorage.getItem(SESSION_PAGES_KEY);
    const pagesSet = new Set<string>(rawPages ? JSON.parse(rawPages) : []);
    pagesSet.add(pathname);
    sessionStorage.setItem(SESSION_PAGES_KEY, JSON.stringify(Array.from(pagesSet)));
    const pageCount = pagesSet.size;

    fetch(`/api/v1/marketing/active?page_path=${encodeURIComponent(pathname)}`, {
      credentials: "include",
    })
      .then((res) => (res.ok ? res.json() : []))
      .then((list: ActiveCampaign[]) => {
        if (!Array.isArray(list) || list.length === 0) return;
        const eligible = list.filter((c) => {
          const dismissedRaw = localStorage.getItem(getCooldownKey(c.id));
          if (!dismissedRaw) return true;
          const dismissedAt = Number(dismissedRaw);
          const cooldownMs = (c.dismissal_cooldown_hours || 24) * 3600 * 1000;
          return Date.now() - dismissedAt > cooldownMs;
        });
        candidatesRef.current = eligible;

        // Immediate check for returning_visitor or page_count triggers
        const pageMatch = eligible.find(
          (c) => c.trigger_type === "page_count" && pageCount >= (c.trigger_page_count || 2)
        );
        if (pageMatch) {
          showCampaign(pageMatch);
          return;
        }
        const returningMatch = eligible.find(
          (c) => c.trigger_type === "returning_visitor" && isReturning
        );
        if (returningMatch) {
          showCampaign(returningMatch);
        }
      })
      .catch(() => {});
  }, [pathname, showCampaign]);

  // Active-time browsing trigger (default 120s, pauses when tab hidden)
  useEffect(() => {
    const timer = setInterval(() => {
      if (document.visibilityState !== "visible") return;
      if (open || sessionStorage.getItem(SESSION_SHOWN_KEY)) return;
      const timed = candidatesRef.current.find(
        (c) => !c.trigger_type || c.trigger_type === "time_on_site"
      );
      if (!timed) return;
      if (document.querySelector('[role="dialog"]')) return;

      activeSecondsRef.current += 1;
      const delay = timed.trigger_delay_seconds ?? 120;
      if (activeSecondsRef.current >= delay) {
        showCampaign(timed);
      }
    }, 1000);

    return () => clearInterval(timer);
  }, [open, showCampaign]);

  // Desktop exit-intent, on_limit_reached, and after_operation triggers
  useEffect(() => {
    const handleMouseLeave = (e: MouseEvent) => {
      if (e.clientY > 10) return;
      const exitCamp = candidatesRef.current.find((c) => c.trigger_type === "exit_intent");
      if (exitCamp) showCampaign(exitCamp);
    };

    const handleOperationCompleted = () => {
      const opCamp = candidatesRef.current.find((c) => c.trigger_type === "after_operation");
      if (opCamp) {
        setTimeout(() => showCampaign(opCamp), 800);
      }
    };

    const handleQuotaUpdated = (ev: Event) => {
      const custom = ev as CustomEvent<{ quota?: { remaining?: number | null } }>;
      if (custom.detail?.quota?.remaining === 0) {
        const limitCamp = candidatesRef.current.find((c) => c.trigger_type === "on_limit_reached");
        if (limitCamp) {
          setTimeout(() => showCampaign(limitCamp), 1500);
        }
      }
    };

    document.addEventListener("mouseleave", handleMouseLeave);
    window.addEventListener("pdfnext:operation-completed", handleOperationCompleted);
    window.addEventListener("pdfnext:quota-updated", handleQuotaUpdated);
    return () => {
      document.removeEventListener("mouseleave", handleMouseLeave);
      window.removeEventListener("pdfnext:operation-completed", handleOperationCompleted);
      window.removeEventListener("pdfnext:quota-updated", handleQuotaUpdated);
    };
  }, [showCampaign]);

  // Live expiration countdown when popup is open
  useEffect(() => {
    if (!open || !campaign?.expires_at) {
      setExpiryLabel(null);
      return;
    }
    const tick = () => setExpiryLabel(formatExpiryCountdown(campaign.expires_at!));
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [open, campaign?.expires_at]);

  const handleDismiss = () => {
    if (campaign) {
      localStorage.setItem(getCooldownKey(campaign.id), String(Date.now()));
      fetch("/api/v1/marketing/events", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ campaign_id: campaign.id, event_type: "dismiss" }),
      }).catch(() => {});
    }
    setOpen(false);
  };

  const handleCopy = async () => {
    if (!campaign?.coupon_code) return;
    try {
      await navigator.clipboard.writeText(campaign.coupon_code);
      setCopied(true);
      toast.success(`Coupon ${campaign.coupon_code} copied.`);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("Could not copy coupon code.");
    }
  };

  const handleClaim = async () => {
    if (!campaign) return;
    setClaiming(true);
    try {
      await fetch("/api/v1/marketing/events", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ campaign_id: campaign.id, event_type: "cta_click" }),
      }).catch(() => {});

      if (campaign.coupon_code) {
        const res = await fetch("/api/v1/coupons/claim", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({ code: campaign.coupon_code, campaign_id: campaign.id }),
        });
        if (res.ok) {
          toast.success(`Offer ${campaign.coupon_code} claimed! It will be available at checkout.`);
          fetch("/api/v1/marketing/events", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            credentials: "include",
            body: JSON.stringify({ campaign_id: campaign.id, event_type: "claim" }),
          }).catch(() => {});
        }
      }
      localStorage.setItem(getCooldownKey(campaign.id), String(Date.now()));
      setOpen(false);
    } finally {
      setClaiming(false);
    }
  };

  if (!open || !campaign) return null;

  return (
    <div
      role="dialog"
      aria-modal="false"
      aria-label={campaign.headline}
      className="fixed bottom-5 right-5 z-50 w-[calc(100%-2.5rem)] max-w-sm rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white/95 dark:bg-slate-950/95 backdrop-blur-xl shadow-2xl p-5 motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-4"
    >
      <button
        type="button"
        onClick={handleDismiss}
        aria-label="Close promotion"
        className="absolute right-3 top-3 rounded-lg p-1 text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
      >
        <X className="size-4" />
      </button>

      <div className="space-y-3">
        <div className="flex items-center justify-between pr-6">
          <PdfNextLogo variant="full" theme="auto" size="sm" />
          {campaign.discount_label && (
            <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2.5 py-0.5 text-[11px] font-semibold text-primary">
              <Sparkles className="size-3" />
              {campaign.discount_label}
            </span>
          )}
        </div>

        <div className="space-y-1">
          <h3 className="text-base font-semibold text-slate-900 dark:text-white leading-snug">
            {campaign.headline}
          </h3>
          {campaign.description && (
            <p className="text-xs text-muted-foreground leading-relaxed">{campaign.description}</p>
          )}
        </div>

        {expiryLabel && (
          <div className="inline-flex items-center gap-1.5 text-[11px] font-mono text-amber-700 dark:text-amber-400">
            <Clock className="size-3" />
            <span>Ends in {expiryLabel}</span>
          </div>
        )}

        {campaign.coupon_code && (
          <div className="flex items-center justify-between rounded-lg border border-dashed border-primary/40 bg-primary/5 px-3 py-2">
            <div className="flex items-center gap-2">
              <Gift className="size-4 text-primary" />
              <span className="font-mono text-xs font-bold tracking-wider text-foreground">
                {campaign.coupon_code}
              </span>
            </div>
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1 text-[11px] font-medium text-primary hover:underline"
            >
              {copied ? <Check className="size-3" /> : <Copy className="size-3" />}
              {copied ? "Copied" : "Copy"}
            </button>
          </div>
        )}

        <div className="flex items-center gap-2 pt-1">
          <Button asChild size="sm" className="flex-1 h-9 text-xs font-semibold" onClick={handleClaim} disabled={claiming}>
            <Link href={campaign.cta_url || "/pricing"}>{campaign.cta_text || "Claim Offer"}</Link>
          </Button>
          <Button variant="outline" size="sm" asChild className="h-9 text-xs">
            <Link href="/pricing" onClick={handleDismiss}>View Plans</Link>
          </Button>
        </div>

        {campaign.terms_text && (
          <p className="text-[10px] text-muted-foreground">{campaign.terms_text}</p>
        )}
      </div>
    </div>
  );
}
