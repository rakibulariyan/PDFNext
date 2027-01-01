"use client";

import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import {
  BarChart3,
  Gauge,
  Gift,
  Loader2,
  Plus,
  Settings,
  Tag,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatCurrency, cn } from "@/lib/utils";

interface ToolLimitRow {
  id: string;
  slug: string;
  name: string;
  category: string;
  processing_mode: string;
  enabled: boolean;
  free_hourly_limit: number;
  pro_hourly_limit: number | null;
  max_file_mb: number;
  batch_limit: number;
  concurrent_job_limit: number;
  priority: number;
  successful_ops: number;
  failed_ops: number;
  limit_exceeded_events: number;
}

interface CouponRow {
  id: string;
  name: string;
  code: string;
  discount_type: string;
  discount_value: number;
  currency: string;
  redemption_count: number;
  total_redemption_limit: number | null;
  is_active: boolean;
  expires_at: string | null;
}

interface CampaignRow {
  id: string;
  name: string;
  headline: string;
  discount_label: string | null;
  trigger_delay_seconds: number;
  dismissal_cooldown_hours: number;
  is_active: boolean;
}

interface CampaignAnalyticsRow {
  campaign_id: string;
  name: string;
  impressions: number;
  dismissals: number;
  cta_clicks: number;
  claims: number;
  purchases: number;
  conversion_rate: number;
  revenue_minor: number;
  discount_minor: number;
}

interface BillingSettingsData {
  default_currency: string;
  tax_rate_bps: number;
  tax_label: string;
  free_default_hourly_limit: number;
  global_worker_concurrency: number;
  invoice_prefix: string;
  support_email?: string | null;
}

export type MonetizationTab = "tool-limits" | "coupons" | "campaigns" | "billing-settings";

export function MonetizationPanel({ initialTab = "tool-limits" }: { initialTab?: MonetizationTab }) {
  const [tab, setTab] = useState<MonetizationTab>(initialTab);
  const [loading, setLoading] = useState(true);

  const [toolLimits, setToolLimits] = useState<ToolLimitRow[]>([]);
  const [coupons, setCoupons] = useState<CouponRow[]>([]);
  const [campaigns, setCampaigns] = useState<CampaignRow[]>([]);
  const [analytics, setAnalytics] = useState<CampaignAnalyticsRow[]>([]);
  const [analyticsDays, setAnalyticsDays] = useState<number | null>(null);
  const [settings, setSettings] = useState<BillingSettingsData | null>(null);

  // Create coupon state
  const [newCouponName, setNewCouponName] = useState("");
  const [newCouponCode, setNewCouponCode] = useState("");
  const [newCouponType, setNewCouponType] = useState("percentage");
  const [newCouponValue, setNewCouponValue] = useState("20");
  const [creatingCoupon, setCreatingCoupon] = useState(false);

  // Create campaign state
  const [newCampName, setNewCampName] = useState("");
  const [newCampHeadline, setNewCampHeadline] = useState("");
  const [newCampLabel, setNewCampLabel] = useState("20% OFF");
  const [newCampDelay, setNewCampDelay] = useState("120");
  const [creatingCamp, setCreatingCamp] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [tlRes, cpRes, cmpRes, anRes, bsRes] = await Promise.all([
        fetch("/api/v1/admin/tool-limits", { credentials: "include" }),
        fetch("/api/v1/admin/coupons", { credentials: "include" }),
        fetch("/api/v1/admin/campaigns", { credentials: "include" }),
        fetch(
          analyticsDays
            ? `/api/v1/admin/marketing/analytics?days=${analyticsDays}`
            : "/api/v1/admin/marketing/analytics",
          { credentials: "include" }
        ),
        fetch("/api/v1/admin/billing-settings", { credentials: "include" }),
      ]);
      if (tlRes.ok) setToolLimits(await tlRes.json());
      if (cpRes.ok) setCoupons(await cpRes.json());
      if (cmpRes.ok) setCampaigns(await cmpRes.json());
      if (anRes.ok) setAnalytics(await anRes.json());
      if (bsRes.ok) setSettings(await bsRes.json());
    } finally {
      setLoading(false);
    }
  }, [analyticsDays]);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleUpdateToolLimit = async (toolId: string, freeHourly: number, concurrent: number) => {
    const res = await fetch(`/api/v1/admin/tool-limits/${toolId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ free_hourly_limit: freeHourly, concurrent_job_limit: concurrent }),
    });
    if (res.ok) {
      toast.success("Tool limit updated.");
      loadAll();
    } else {
      toast.error("Failed to update tool limit.");
    }
  };

  const handleCreateCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreatingCoupon(true);
    try {
      const val = Number(newCouponValue);
      const res = await fetch("/api/v1/admin/coupons", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          name: newCouponName.trim(),
          code: newCouponCode.trim().toUpperCase(),
          discount_type: newCouponType,
          discount_value: newCouponType === "fixed" ? Math.round(val * 100) : Math.round(val),
          currency: "INR",
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.detail?.error?.message || "Could not create coupon.");
      toast.success(`Coupon ${data.code} created.`);
      setNewCouponName("");
      setNewCouponCode("");
      loadAll();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Coupon creation failed.");
    } finally {
      setCreatingCoupon(false);
    }
  };

  const handleToggleCoupon = async (c: CouponRow) => {
    const res = await fetch(`/api/v1/admin/coupons/${c.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ is_active: !c.is_active }),
    });
    if (res.ok) {
      toast.success(`Coupon ${c.code} ${!c.is_active ? "activated" : "deactivated"}.`);
      loadAll();
    }
  };

  const handleCreateCampaign = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreatingCamp(true);
    try {
      const res = await fetch("/api/v1/admin/campaigns", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          name: newCampName.trim(),
          headline: newCampHeadline.trim(),
          discount_label: newCampLabel.trim() || undefined,
          trigger_delay_seconds: Math.max(0, Number(newCampDelay) || 120),
          dismissal_cooldown_hours: 24,
          max_impressions_per_session: 1,
          is_active: true,
          is_public: true,
        }),
      });
      if (!res.ok) throw new Error("Could not create campaign.");
      toast.success("Campaign created.");
      setNewCampName("");
      setNewCampHeadline("");
      loadAll();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Campaign creation failed.");
    } finally {
      setCreatingCamp(false);
    }
  };

  const handleSaveBillingSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settings) return;
    const res = await fetch("/api/v1/admin/billing-settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify(settings),
    });
    if (res.ok) toast.success("Billing settings saved.");
    else toast.error("Failed to save settings.");
  };

  const tabs: Array<{ id: MonetizationTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: "tool-limits", label: "Tool Limits", icon: Gauge },
    { id: "coupons", label: "Coupons & Discounts", icon: Tag },
    { id: "campaigns", label: "Marketing & Analytics", icon: Gift },
    { id: "billing-settings", label: "Billing Settings", icon: Settings },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-2">
        {tabs.map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-medium transition-colors",
                tab === t.id
                  ? "bg-primary text-primary-foreground shadow-sm"
                  : "glass-surface text-muted-foreground hover:text-foreground"
              )}
            >
              <Icon className="size-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      {loading ? (
        <div className="glass-surface rounded-2xl p-10 flex justify-center">
          <Loader2 className="size-5 animate-spin text-primary" />
        </div>
      ) : (
        <>
          {tab === "tool-limits" && (
            <div className="glass-surface rounded-[20px] p-5 space-y-4 overflow-x-auto">
              <div>
                <h2 className="text-base font-semibold">Per-Tool Usage &amp; Concurrency Limits</h2>
                <p className="text-xs text-muted-foreground">
                  Configure free rolling-hour limits and fair-use concurrency across every PDFNext tool.
                </p>
              </div>
              <table className="w-full text-xs">
                <thead className="border-b border-border text-left text-muted-foreground">
                  <tr>
                    <th className="py-2 pr-3">Tool</th>
                    <th className="py-2 px-2">Free / hr</th>
                    <th className="py-2 px-2">Concurrent</th>
                    <th className="py-2 px-2">Max MB</th>
                    <th className="py-2 px-2">Succeeded</th>
                    <th className="py-2 px-2">Failed</th>
                    <th className="py-2 px-2">Limit Hits</th>
                    <th className="py-2 pl-2">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                  {toolLimits.map((t) => (
                    <tr key={t.id}>
                      <td className="py-2.5 pr-3">
                        <p className="font-medium">{t.name}</p>
                        <p className="text-[11px] text-muted-foreground">{t.slug}</p>
                      </td>
                      <td className="py-2 px-2 tabular-nums">{t.free_hourly_limit}</td>
                      <td className="py-2 px-2 tabular-nums">{t.concurrent_job_limit}</td>
                      <td className="py-2 px-2 tabular-nums">{t.max_file_mb}</td>
                      <td className="py-2 px-2 tabular-nums text-emerald-600 dark:text-emerald-400">{t.successful_ops}</td>
                      <td className="py-2 px-2 tabular-nums">{t.failed_ops}</td>
                      <td className="py-2 px-2 tabular-nums text-amber-600 dark:text-amber-400">{t.limit_exceeded_events}</td>
                      <td className="py-2 pl-2">
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-7 text-[11px]"
                          onClick={() => {
                            const val = prompt(`Free hourly limit for ${t.name}:`, String(t.free_hourly_limit));
                            if (val === null) return;
                            const num = Math.max(0, Number(val));
                            if (Number.isNaN(num)) return;
                            handleUpdateToolLimit(t.id, num, t.concurrent_job_limit);
                          }}
                        >
                          Edit
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {tab === "coupons" && (
            <div className="space-y-5">
              <form onSubmit={handleCreateCoupon} className="glass-surface rounded-[20px] p-5 grid grid-cols-1 sm:grid-cols-5 gap-3 items-end">
                <div className="space-y-1">
                  <Label className="text-[11px]">Coupon Name</Label>
                  <Input value={newCouponName} onChange={(e) => setNewCouponName(e.target.value)} placeholder="Launch Promo" required className="h-9 text-xs" />
                </div>
                <div className="space-y-1">
                  <Label className="text-[11px]">Code</Label>
                  <Input value={newCouponCode} onChange={(e) => setNewCouponCode(e.target.value.toUpperCase())} placeholder="SAVE20" required className="h-9 text-xs font-mono uppercase" />
                </div>
                <div className="space-y-1">
                  <Label className="text-[11px]">Type</Label>
                  <select
                    value={newCouponType}
                    onChange={(e) => setNewCouponType(e.target.value)}
                    className="h-9 w-full rounded-md border border-input bg-background px-2 text-xs"
                  >
                    <option value="percentage">Percentage (%)</option>
                    <option value="fixed">Fixed (INR)</option>
                    <option value="free_access">Free Access (100%)</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <Label className="text-[11px]">Value</Label>
                  <Input type="number" min="0" value={newCouponValue} onChange={(e) => setNewCouponValue(e.target.value)} required className="h-9 text-xs" />
                </div>
                <Button type="submit" size="sm" disabled={creatingCoupon} className="h-9 text-xs gap-1">
                  <Plus className="size-3.5" />
                  Create Coupon
                </Button>
              </form>

              <div className="glass-surface rounded-[20px] p-5 overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="border-b border-border text-left text-muted-foreground">
                    <tr>
                      <th className="py-2 pr-3">Code</th>
                      <th className="py-2 px-2">Name</th>
                      <th className="py-2 px-2">Discount</th>
                      <th className="py-2 px-2">Redemptions</th>
                      <th className="py-2 px-2">Status</th>
                      <th className="py-2 pl-2">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/60">
                    {coupons.map((c) => (
                      <tr key={c.id}>
                        <td className="py-2.5 pr-3 font-mono font-semibold">{c.code}</td>
                        <td className="py-2 px-2">{c.name}</td>
                        <td className="py-2 px-2 tabular-nums">
                          {c.discount_type === "percentage"
                            ? `${c.discount_value}%`
                            : c.discount_type === "fixed"
                            ? formatCurrency(c.discount_value, c.currency)
                            : c.discount_type}
                        </td>
                        <td className="py-2 px-2 tabular-nums">
                          {c.redemption_count} / {c.total_redemption_limit ?? "∞"}
                        </td>
                        <td className="py-2 px-2">
                          <Badge variant={c.is_active ? "default" : "secondary"} className="text-[10px]">
                            {c.is_active ? "Active" : "Inactive"}
                          </Badge>
                        </td>
                        <td className="py-2 pl-2">
                          <Button variant="outline" size="sm" className="h-7 text-[11px]" onClick={() => handleToggleCoupon(c)}>
                            {c.is_active ? "Disable" : "Enable"}
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {tab === "campaigns" && (
            <div className="space-y-5">
              <form onSubmit={handleCreateCampaign} className="glass-surface rounded-[20px] p-5 grid grid-cols-1 sm:grid-cols-5 gap-3 items-end">
                <div className="space-y-1">
                  <Label className="text-[11px]">Campaign Name</Label>
                  <Input value={newCampName} onChange={(e) => setNewCampName(e.target.value)} placeholder="Pro Upgrade Offer" required className="h-9 text-xs" />
                </div>
                <div className="space-y-1 sm:col-span-2">
                  <Label className="text-[11px]">Popup Headline</Label>
                  <Input value={newCampHeadline} onChange={(e) => setNewCampHeadline(e.target.value)} placeholder="Save 20% on PDFNext Pro" required className="h-9 text-xs" />
                </div>
                <div className="space-y-1">
                  <Label className="text-[11px]">Delay (sec)</Label>
                  <Input type="number" min="0" value={newCampDelay} onChange={(e) => setNewCampDelay(e.target.value)} className="h-9 text-xs" />
                </div>
                <Button type="submit" size="sm" disabled={creatingCamp} className="h-9 text-xs gap-1">
                  <Plus className="size-3.5" />
                  Launch
                </Button>
              </form>

              <div className="glass-surface rounded-[20px] p-5 space-y-3 overflow-x-auto">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold flex items-center gap-1.5">
                    <BarChart3 className="size-4 text-primary" />
                    Live Campaign Analytics
                  </h3>
                  <div className="flex gap-1.5">
                    {([null, 7, 30] as Array<number | null>).map((d) => (
                      <Button
                        key={d ?? "all"}
                        type="button"
                        size="sm"
                        variant={analyticsDays === d ? "default" : "outline"}
                        className="h-7 text-[11px] px-2.5"
                        onClick={() => setAnalyticsDays(d)}
                      >
                        {d ? `Last ${d}d` : "All Time"}
                      </Button>
                    ))}
                  </div>
                </div>
                <table className="w-full text-xs">
                  <thead className="border-b border-border text-left text-muted-foreground">
                    <tr>
                      <th className="py-2 pr-3">Campaign</th>
                      <th className="py-2 px-2">Impressions</th>
                      <th className="py-2 px-2">Dismissals</th>
                      <th className="py-2 px-2">Claims</th>
                      <th className="py-2 px-2">Purchases</th>
                      <th className="py-2 px-2">Conv. Rate</th>
                      <th className="py-2 pl-2">Revenue</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/60">
                    {analytics.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="py-6 text-center text-muted-foreground">
                          No marketing campaigns yet.
                        </td>
                      </tr>
                    ) : (
                      analytics.map((a) => (
                        <tr key={a.campaign_id}>
                          <td className="py-2.5 pr-3 font-medium">{a.name}</td>
                          <td className="py-2 px-2 tabular-nums">{a.impressions}</td>
                          <td className="py-2 px-2 tabular-nums">{a.dismissals}</td>
                          <td className="py-2 px-2 tabular-nums">{a.claims}</td>
                          <td className="py-2 px-2 tabular-nums">{a.purchases}</td>
                          <td className="py-2 px-2 tabular-nums">{a.conversion_rate}%</td>
                          <td className="py-2 pl-2 tabular-nums">{formatCurrency(a.revenue_minor, "INR")}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {tab === "billing-settings" && settings && (
            <form onSubmit={handleSaveBillingSettings} className="glass-surface rounded-[20px] p-5 space-y-4 max-w-xl">
              <h2 className="text-base font-semibold">Global Billing &amp; Quota Defaults</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1">
                  <Label className="text-xs">Default Free Hourly Limit</Label>
                  <Input
                    type="number"
                    min="0"
                    value={settings.free_default_hourly_limit}
                    onChange={(e) => setSettings({ ...settings, free_default_hourly_limit: Number(e.target.value) })}
                    className="h-9 text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Global Worker Concurrency</Label>
                  <Input
                    type="number"
                    min="1"
                    value={settings.global_worker_concurrency}
                    onChange={(e) => setSettings({ ...settings, global_worker_concurrency: Number(e.target.value) })}
                    className="h-9 text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Tax Rate (basis points, e.g. 1800 = 18%)</Label>
                  <Input
                    type="number"
                    min="0"
                    value={settings.tax_rate_bps}
                    onChange={(e) => setSettings({ ...settings, tax_rate_bps: Number(e.target.value) })}
                    className="h-9 text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Invoice Prefix</Label>
                  <Input
                    value={settings.invoice_prefix}
                    onChange={(e) => setSettings({ ...settings, invoice_prefix: e.target.value })}
                    className="h-9 text-xs"
                  />
                </div>
              </div>
              <Button type="submit" size="sm" className="text-xs">Save Settings</Button>
            </form>
          )}
        </>
      )}
    </div>
  );
}
