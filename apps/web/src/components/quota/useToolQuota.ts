"use client";

import { useCallback, useEffect, useState } from "react";
import type { QuotaStatus } from "@/components/quota/UsageLimitModal";

export const QUOTA_UPDATED_EVENT = "pdfnext:quota-updated";

export function notifyQuotaUpdated(toolSlug: string, quota?: QuotaStatus) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(
    new CustomEvent(QUOTA_UPDATED_EVENT, { detail: { toolSlug, quota } })
  );
}

async function ensureGuestSession() {
  try {
    await fetch("/api/v1/guest/session", {
      method: "POST",
      credentials: "include",
    });
  } catch {
    // Non-blocking fallback
  }
}

export function useToolQuota(toolSlug: string) {
  const [quota, setQuota] = useState<QuotaStatus | null>(null);
  const [limitModalOpen, setLimitModalOpen] = useState(false);

  const refreshQuota = useCallback(async () => {
    try {
      const res = await fetch(`/api/v1/quota/tools/${encodeURIComponent(toolSlug)}`, {
        credentials: "include",
      });
      if (!res.ok) return null;
      const data: QuotaStatus = await res.json();
      setQuota(data);
      notifyQuotaUpdated(toolSlug, data);
      return data;
    } catch {
      return null;
    }
  }, [toolSlug]);

  useEffect(() => {
    refreshQuota();
  }, [refreshQuota]);

  const reserveSlot = useCallback(
    async (idempotencyKey?: string): Promise<{ ok: boolean; reservationId: string | null }> => {
      try {
        await ensureGuestSession();
        const key =
          idempotencyKey ||
          (typeof crypto !== "undefined" && crypto.randomUUID
            ? crypto.randomUUID()
            : `${toolSlug}-${Date.now()}-${Math.random().toString(36).slice(2)}`);

        const res = await fetch("/api/v1/quota/reserve", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({ tool_slug: toolSlug, idempotency_key: key }),
        });

        if (res.status === 429) {
          const data = await res.json().catch(() => ({}));
          const q: QuotaStatus | undefined = data?.detail?.quota;
          if (q) {
            setQuota(q);
            notifyQuotaUpdated(toolSlug, q);
          }
          setLimitModalOpen(true);
          return { ok: false, reservationId: null };
        }

        if (!res.ok) {
          // If backend quota endpoint is unreachable in offline mode, do not break client tools
          return { ok: true, reservationId: null };
        }

        const data = await res.json();
        if (data?.quota) {
          setQuota(data.quota);
          notifyQuotaUpdated(toolSlug, data.quota);
        }
        return { ok: true, reservationId: data?.reservation_id || null };
      } catch {
        // Offline client-side processing cannot be strictly enforced server-side
        return { ok: true, reservationId: null };
      }
    },
    [toolSlug]
  );

  const finalizeSlot = useCallback(
    async (reservationId: string | null) => {
      if (!reservationId) {
        await refreshQuota();
        return;
      }
      try {
        const res = await fetch("/api/v1/quota/finalize", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({ reservation_id: reservationId }),
        });
        if (res.ok) {
          const data: QuotaStatus = await res.json();
          setQuota(data);
          notifyQuotaUpdated(toolSlug, data);
        }
      } catch {
        // Non-blocking
      }
    },
    [toolSlug, refreshQuota]
  );

  const releaseSlot = useCallback(
    async (reservationId: string | null) => {
      if (!reservationId) return;
      try {
        const res = await fetch("/api/v1/quota/release", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({ reservation_id: reservationId }),
        });
        if (res.ok) {
          const data: QuotaStatus = await res.json();
          setQuota(data);
          notifyQuotaUpdated(toolSlug, data);
        }
      } catch {
        // Non-blocking
      }
    },
    [toolSlug]
  );

  const showLimitFromPayload = useCallback(
    (q: QuotaStatus | null | undefined) => {
      if (q) {
        setQuota(q);
        notifyQuotaUpdated(toolSlug, q);
      }
      setLimitModalOpen(true);
    },
    [toolSlug]
  );

  return {
    quota,
    limitModalOpen,
    setLimitModalOpen,
    refreshQuota,
    reserveSlot,
    finalizeSlot,
    releaseSlot,
    showLimitFromPayload,
  };
}
