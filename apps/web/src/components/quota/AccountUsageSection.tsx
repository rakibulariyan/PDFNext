"use client";

import { useEffect, useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Loader2, Tag } from "lucide-react";
import type { QuotaStatus } from "@/components/quota/UsageLimitModal";

interface ClaimedCoupon {
  claim_id: string;
  code: string;
  name: string;
  discount_type: string;
  discount_value: number;
  currency: string;
  expires_at?: string | null;
}

export function AccountUsageSection({ isPro }: { isPro: boolean }) {
  const [tools, setTools] = useState<QuotaStatus[]>([]);
  const [claims, setClaims] = useState<ClaimedCoupon[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      fetch("/api/v1/quota/me", { credentials: "include" }).then((r) => (r.ok ? r.json() : null)),
      fetch("/api/v1/coupons/claimed", { credentials: "include" }).then((r) => (r.ok ? r.json() : [])),
    ])
      .then(([qData, cData]) => {
        if (qData?.tools && Array.isArray(qData.tools)) setTools(qData.tools);
        if (Array.isArray(cData)) setClaims(cData);
      })
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="flex justify-center py-8">
        <Loader2 className="size-5 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Per-Tool Usage (Rolling 60-Minute Window)</CardTitle>
          <CardDescription className="text-xs">
            {isPro
              ? "PDFNext Pro removes the free-tier hourly cap while applying fair-use concurrency limits."
              : "Each tool has an independent allowance of 4 successful operations per rolling hour."}
          </CardDescription>
        </CardHeader>
        <CardContent className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {tools.map((t) => {
            const limit = t.limit ?? 4;
            const pct = t.is_unlimited ? 0 : limit > 0 ? Math.min(100, Math.round((t.used / limit) * 100)) : 0;
            return (
              <div key={t.tool_slug} className="rounded-lg border border-border p-3 space-y-2 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium truncate">{t.tool_name}</span>
                  <span className="tabular-nums text-[11px] text-muted-foreground shrink-0">
                    {t.is_unlimited ? "No cap" : `${t.remaining} / ${limit} left`}
                  </span>
                </div>
                {!t.is_unlimited && <Progress value={pct} className="h-1.5" />}
              </div>
            );
          })}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <Tag className="size-4 text-primary" />
            Claimed Coupons &amp; Offers
          </CardTitle>
        </CardHeader>
        <CardContent>
          {claims.length === 0 ? (
            <p className="text-xs text-muted-foreground">No claimed coupons yet.</p>
          ) : (
            <div className="space-y-2">
              {claims.map((c) => (
                <div key={c.claim_id} className="flex items-center justify-between rounded-lg border border-border p-3 text-xs">
                  <div>
                    <p className="font-mono font-semibold">{c.code}</p>
                    <p className="text-[11px] text-muted-foreground">{c.name}</p>
                  </div>
                  <Badge variant="outline">
                    {c.discount_type === "percentage" ? `${c.discount_value}% OFF` : c.discount_type}
                  </Badge>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
