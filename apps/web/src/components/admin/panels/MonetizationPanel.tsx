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
  internal_description?: string | null;
  public_description?: string | null;
  discount_type: string;
  discount_value: number;
  currency: string;
  applicable_plans?: string[];
  applicable_intervals?: string[];
  min_purchase_minor?: number;
  max_discount_minor?: number | null;
  redemption_count: number;
  verified_redemptions?: number;
  unique_customers?: number;
  total_discount_minor?: number;
  total_revenue_minor?: number;
  total_redemption_limit: number | null;
  per_user_redemption_limit?: number;
  eligible_segment?: string;
  duration?: string;
  is_stackable?: boolean;
  is_active: boolean;
  status?: string;
  starts_at?: string | null;
  expires_at: string | null;
}

interface CouponRedemptionRow {
  id: string;
  coupon_code: string;
  customer_name?: string | null;
  customer_email: string;
  plan_name?: string | null;
  billing_interval?: string | null;
  original_minor: number;
  discount_minor: number;
  final_minor: number;
  currency: string;
  provider_order_id?: string | null;
  provider_payment_id?: string | null;
  payment_status: string;
  subscription_expiry?: string | null;
  redeemed_at: string;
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
  campaign_type?: string;
  headline?: string;
  description?: string | null;
  discount_label?: string | null;
  coupon_id?: string | null;
  coupon_code?: string | null;
  user_targeting?: string;
  trigger_type?: string;
  trigger_delay_seconds?: number;
  dismissal_cooldown_hours?: number;
  priority?: number;
  auto_apply_discount?: boolean;
  starts_at?: string | null;
  expires_at?: string | null;
  is_public?: boolean;
  is_active?: boolean;
  status?: string;
  impressions: number;
  dismissals: number;
  cta_clicks: number;
  claims: number;
  purchases: number;
  claim_rate?: number;
  conversion_rate: number;
  claim_to_purchase_rate?: number;
  revenue_minor: number;
  refunds_minor?: number;
  net_revenue_minor?: number;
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

  // Create / Edit coupon modal state
  const [couponModalOpen, setCouponModalOpen] = useState(false);
  const [editingCouponId, setEditingCouponId] = useState<string | null>(null);
  const [couponSearch, setCouponSearch] = useState("");
  const [couponStatusFilter, setCouponStatusFilter] = useState("all");
  const [newCouponName, setNewCouponName] = useState("");
  const [newCouponCode, setNewCouponCode] = useState("");
  const [newCouponInternalDesc, setNewCouponInternalDesc] = useState("");
  const [newCouponPublicDesc, setNewCouponPublicDesc] = useState("");
  const [newCouponType, setNewCouponType] = useState("percentage");
  const [newCouponValue, setNewCouponValue] = useState("20");
  const [newCouponMinPurchase, setNewCouponMinPurchase] = useState("0");
  const [newCouponMaxDiscount, setNewCouponMaxDiscount] = useState("");
  const [newCouponTotalLimit, setNewCouponTotalLimit] = useState("");
  const [newCouponPerUserLimit, setNewCouponPerUserLimit] = useState("1");
  const [newCouponSegment, setNewCouponSegment] = useState("all");
  const [newCouponDuration, setNewCouponDuration] = useState("first_payment");
  const [newCouponStarts, setNewCouponStarts] = useState("");
  const [newCouponExpires, setNewCouponExpires] = useState("");
  const [creatingCoupon, setCreatingCoupon] = useState(false);

  // Redemption history modal state
  const [redemptionCoupon, setRedemptionCoupon] = useState<CouponRow | null>(null);
  const [redemptions, setRedemptions] = useState<CouponRedemptionRow[]>([]);
  const [loadingRedemptions, setLoadingRedemptions] = useState(false);

  // Create / Edit campaign state
  const [editingCampId, setEditingCampId] = useState<string | null>(null);
  const [newCampName, setNewCampName] = useState("");
  const [newCampHeadline, setNewCampHeadline] = useState("");
  const [newCampDesc, setNewCampDesc] = useState("");
  const [newCampCouponId, setNewCampCouponId] = useState("");
  const [newCampType, setNewCampType] = useState("discount_popup");
  const [newCampTargeting, setNewCampTargeting] = useState("free_and_guests");
  const [newCampTrigger, setNewCampTrigger] = useState("time_on_site");
  const [newCampDelay, setNewCampDelay] = useState("30");
  const [newCampCooldown, setNewCampCooldown] = useState("24");
  const [newCampPriority, setNewCampPriority] = useState("10");
  const [newCampAutoApply, setNewCampAutoApply] = useState(true);
  const [newCampStarts, setNewCampStarts] = useState("");
  const [newCampExpires, setNewCampExpires] = useState("");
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

  const resetCouponForm = () => {
    setEditingCouponId(null);
    setNewCouponName("");
    setNewCouponCode("");
    setNewCouponInternalDesc("");
    setNewCouponPublicDesc("");
    setNewCouponType("percentage");
    setNewCouponValue("20");
    setNewCouponMinPurchase("0");
    setNewCouponMaxDiscount("");
    setNewCouponTotalLimit("");
    setNewCouponPerUserLimit("1");
    setNewCouponSegment("all");
    setNewCouponDuration("first_payment");
    setNewCouponStarts("");
    setNewCouponExpires("");
  };

  const openEditCoupon = (c: CouponRow) => {
    setEditingCouponId(c.id);
    setNewCouponName(c.name);
    setNewCouponCode(c.code);
    setNewCouponInternalDesc(c.internal_description || "");
    setNewCouponPublicDesc(c.public_description || "");
    setNewCouponType(c.discount_type);
    setNewCouponValue(
      c.discount_type === "fixed" ? String((c.discount_value / 100).toFixed(0)) : String(c.discount_value)
    );
    setNewCouponMinPurchase(String(((c.min_purchase_minor || 0) / 100).toFixed(0)));
    setNewCouponMaxDiscount(c.max_discount_minor != null ? String((c.max_discount_minor / 100).toFixed(0)) : "");
    setNewCouponTotalLimit(c.total_redemption_limit != null ? String(c.total_redemption_limit) : "");
    setNewCouponPerUserLimit(String(c.per_user_redemption_limit ?? 1));
    setNewCouponSegment(c.eligible_segment || "all");
    setNewCouponDuration(c.duration || "first_payment");
    setNewCouponStarts(c.starts_at ? c.starts_at.slice(0, 16) : "");
    setNewCouponExpires(c.expires_at ? c.expires_at.slice(0, 16) : "");
    setCouponModalOpen(true);
  };

  const handleGenerateCouponCode = () => {
    const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    let code = "PDF";
    for (let i = 0; i < 6; i++) code += chars[Math.floor(Math.random() * chars.length)];
    setNewCouponCode(code);
  };

  const handleSaveCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    const val = Number(newCouponValue) || 0;
    if (!newCouponTotalLimit && ((newCouponType === "percentage" && val >= 50) || newCouponType === "free_access")) {
      if (!window.confirm("This high-value coupon has UNLIMITED total redemptions. Continue?")) {
        return;
      }
    }
    setCreatingCoupon(true);
    try {
      const payload = {
        name: newCouponName.trim(),
        code: newCouponCode.trim().toUpperCase(),
        internal_description: newCouponInternalDesc.trim() || null,
        public_description: newCouponPublicDesc.trim() || null,
        discount_type: newCouponType,
        discount_value: newCouponType === "fixed" ? Math.round(val * 100) : newCouponType === "free_access" ? 100 : Math.round(val),
        currency: "INR",
        min_purchase_minor: Math.max(0, Math.round((Number(newCouponMinPurchase) || 0) * 100)),
        max_discount_minor: newCouponMaxDiscount ? Math.round(Number(newCouponMaxDiscount) * 100) : null,
        total_redemption_limit: newCouponTotalLimit ? Math.max(1, Number(newCouponTotalLimit)) : null,
        per_user_redemption_limit: Math.max(1, Number(newCouponPerUserLimit) || 1),
        eligible_segment: newCouponSegment,
        duration: newCouponDuration,
        starts_at: newCouponStarts ? new Date(newCouponStarts).toISOString() : null,
        expires_at: newCouponExpires ? new Date(newCouponExpires).toISOString() : null,
      };
      const url = editingCouponId ? `/api/v1/admin/coupons/${editingCouponId}` : "/api/v1/admin/coupons";
      const res = await fetch(url, {
        method: editingCouponId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.detail?.error?.message || "Could not save coupon.");
      toast.success(editingCouponId ? "Coupon updated." : `Coupon ${data.code} created.`);
      setCouponModalOpen(false);
      resetCouponForm();
      loadAll();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Coupon save failed.");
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

  const handleDuplicateCoupon = async (c: CouponRow) => {
    const res = await fetch(`/api/v1/admin/coupons/${c.id}/duplicate`, {
      method: "POST",
      credentials: "include",
    });
    if (res.ok) {
      toast.success(`Duplicated ${c.code} (paused for review).`);
      loadAll();
    } else {
      toast.error("Failed to duplicate coupon.");
    }
  };

  const handleDeleteCoupon = async (c: CouponRow) => {
    if (!window.confirm(`Delete unused coupon "${c.code}"?`)) return;
    const res = await fetch(`/api/v1/admin/coupons/${c.id}`, {
      method: "DELETE",
      credentials: "include",
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok) {
      toast.success(`Coupon ${c.code} deleted.`);
      loadAll();
    } else {
      toast.error(data.detail?.error?.message || "Cannot delete coupon.");
    }
  };

  const handleViewRedemptions = async (c: CouponRow) => {
    setRedemptionCoupon(c);
    setLoadingRedemptions(true);
    setRedemptions([]);
    try {
      const res = await fetch(`/api/v1/admin/coupons/${c.id}/redemptions`, { credentials: "include" });
      if (res.ok) setRedemptions(await res.json());
    } finally {
      setLoadingRedemptions(false);
    }
  };

  const handleExportRedemptionsCsv = () => {
    if (!redemptionCoupon) return;
    const headers = ["Customer", "Email", "Plan", "Original", "Discount", "Paid", "Order ID", "Payment ID", "Status", "Date"];
    const rows = redemptions.map((r) => [
      r.customer_name || "",
      r.customer_email,
      r.plan_name || "",
      (r.original_minor / 100).toFixed(2),
      (r.discount_minor / 100).toFixed(2),
      (r.final_minor / 100).toFixed(2),
      r.provider_order_id || "",
      r.provider_payment_id || "",
      r.payment_status,
      r.redeemed_at,
    ]);
    const csv = [headers, ...rows].map((row) => row.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `coupon-${redemptionCoupon.code}-redemptions.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const resetCampForm = () => {
    setEditingCampId(null);
    setNewCampName("");
    setNewCampHeadline("");
    setNewCampDesc("");
    setNewCampCouponId("");
    setNewCampType("discount_popup");
    setNewCampTargeting("free_and_guests");
    setNewCampTrigger("time_on_site");
    setNewCampDelay("30");
    setNewCampCooldown("24");
    setNewCampPriority("10");
    setNewCampAutoApply(true);
    setNewCampStarts("");
    setNewCampExpires("");
  };

  const handleSaveCampaign = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreatingCamp(true);
    try {
      const selectedCoupon = coupons.find((c) => c.id === newCampCouponId);
      const derivedLabel = selectedCoupon
        ? selectedCoupon.discount_type === "percentage"
          ? `${selectedCoupon.discount_value}% OFF`
          : selectedCoupon.discount_type === "fixed"
          ? `₹${(selectedCoupon.discount_value / 100).toFixed(0)} OFF`
          : "100% OFF"
        : undefined;

      const body = {
        name: newCampName.trim(),
        headline: newCampHeadline.trim(),
        description: newCampDesc.trim() || null,
        campaign_type: newCampType,
        coupon_id: newCampCouponId || null,
        discount_label: derivedLabel || null,
        user_targeting: newCampTargeting,
        trigger_type: newCampTrigger,
        trigger_delay_seconds: Math.max(0, Number(newCampDelay) || 0),
        dismissal_cooldown_hours: Math.max(0, Number(newCampCooldown) || 24),
        priority: Number(newCampPriority) || 0,
        auto_apply_discount: newCampAutoApply,
        starts_at: newCampStarts ? new Date(newCampStarts).toISOString() : null,
        expires_at: newCampExpires ? new Date(newCampExpires).toISOString() : null,
        max_impressions_per_session: 1,
        is_active: true,
        is_public: true,
      };

      const url = editingCampId
        ? `/api/v1/admin/campaigns/${editingCampId}`
        : "/api/v1/admin/campaigns";
      const res = await fetch(url, {
        method: editingCampId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(body),
      });
      if (!res.ok) throw new Error(editingCampId ? "Could not update campaign." : "Could not create campaign.");
      toast.success(editingCampId ? "Campaign updated." : "Campaign launched.");
      resetCampForm();
      loadAll();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Campaign save failed.");
    } finally {
      setCreatingCamp(false);
    }
  };

  const handleCampaignAction = async (
    camp: CampaignAnalyticsRow,
    action: "pause" | "resume" | "duplicate" | "archive"
  ) => {
    try {
      let res: Response;
      if (action === "pause" || action === "resume") {
        res = await fetch(`/api/v1/admin/campaigns/${camp.campaign_id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({ is_active: action === "resume", is_public: true }),
        });
      } else if (action === "duplicate") {
        res = await fetch(`/api/v1/admin/campaigns/${camp.campaign_id}/duplicate`, {
          method: "POST",
          credentials: "include",
        });
      } else {
        if (!window.confirm(`Archive campaign "${camp.name}"? Historical analytics will be preserved.`)) return;
        res = await fetch(`/api/v1/admin/campaigns/${camp.campaign_id}`, {
          method: "DELETE",
          credentials: "include",
        });
      }
      if (!res.ok) throw new Error(`Failed to ${action} campaign.`);
      toast.success(`Campaign ${action} completed.`);
      loadAll();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Action failed.");
    }
  };

  const startEditCampaign = (a: CampaignAnalyticsRow) => {
    setEditingCampId(a.campaign_id);
    setNewCampName(a.name);
    setNewCampHeadline(a.headline || "");
    setNewCampDesc(a.description || "");
    setNewCampCouponId(a.coupon_id || "");
    setNewCampType(a.campaign_type || "discount_popup");
    setNewCampTargeting(a.user_targeting || "free_and_guests");
    setNewCampTrigger(a.trigger_type || "time_on_site");
    setNewCampDelay(String(a.trigger_delay_seconds ?? 30));
    setNewCampCooldown(String(a.dismissal_cooldown_hours ?? 24));
    setNewCampPriority(String(a.priority ?? 10));
    setNewCampAutoApply(a.auto_apply_discount ?? true);
    setNewCampStarts(a.starts_at ? a.starts_at.slice(0, 16) : "");
    setNewCampExpires(a.expires_at ? a.expires_at.slice(0, 16) : "");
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

          {tab === "coupons" && (() => {
            const activeCnt = coupons.filter((c) => (c.status || (c.is_active ? "active" : "inactive")) === "active").length;
            const schedCnt = coupons.filter((c) => c.status === "scheduled").length;
            const expCnt = coupons.filter((c) => c.status === "expired").length;
            const totalRed = coupons.reduce((s, c) => s + (c.redemption_count || 0), 0);
            const totalDisc = coupons.reduce((s, c) => s + (c.total_discount_minor || 0), 0);
            const totalRev = coupons.reduce((s, c) => s + (c.total_revenue_minor || 0), 0);
            const filtered = coupons.filter((c) => {
              const eff = c.status || (c.is_active ? "active" : "inactive");
              if (couponStatusFilter !== "all" && eff !== couponStatusFilter) return false;
              if (couponSearch.trim()) {
                const q = couponSearch.trim().toLowerCase();
                if (!`${c.code} ${c.name}`.toLowerCase().includes(q)) return false;
              }
              return true;
            });

            // Live ₹499 discount preview inside modal
            const previewOrig = 49900;
            const pvNum = Number(newCouponValue) || 0;
            let previewDisc = 0;
            if (newCouponType === "percentage") previewDisc = Math.floor((previewOrig * Math.max(0, Math.min(100, pvNum))) / 100);
            else if (newCouponType === "fixed") previewDisc = Math.min(previewOrig, Math.round(pvNum * 100));
            else if (newCouponType === "free_access") previewDisc = previewOrig;
            if (newCouponMaxDiscount) previewDisc = Math.min(previewDisc, Math.round(Number(newCouponMaxDiscount) * 100));
            const previewFinal = Math.max(0, previewOrig - previewDisc);

            return (
              <div className="space-y-5">
                {/* 7 Dashboard KPI Cards */}
                <div className="grid grid-cols-2 md:grid-cols-4 xl:grid-cols-7 gap-3">
                  <div className="glass-surface rounded-[16px] p-3.5">
                    <p className="text-[10px] uppercase text-muted-foreground">Total</p>
                    <p className="text-lg font-bold tabular-nums">{coupons.length}</p>
                  </div>
                  <div className="glass-surface rounded-[16px] p-3.5">
                    <p className="text-[10px] uppercase text-muted-foreground">Active</p>
                    <p className="text-lg font-bold tabular-nums text-emerald-600 dark:text-emerald-400">{activeCnt}</p>
                  </div>
                  <div className="glass-surface rounded-[16px] p-3.5">
                    <p className="text-[10px] uppercase text-muted-foreground">Scheduled</p>
                    <p className="text-lg font-bold tabular-nums text-sky-600 dark:text-sky-400">{schedCnt}</p>
                  </div>
                  <div className="glass-surface rounded-[16px] p-3.5">
                    <p className="text-[10px] uppercase text-muted-foreground">Expired</p>
                    <p className="text-lg font-bold tabular-nums text-amber-600 dark:text-amber-400">{expCnt}</p>
                  </div>
                  <div className="glass-surface rounded-[16px] p-3.5">
                    <p className="text-[10px] uppercase text-muted-foreground">Redemptions</p>
                    <p className="text-lg font-bold tabular-nums">{totalRed}</p>
                  </div>
                  <div className="glass-surface rounded-[16px] p-3.5">
                    <p className="text-[10px] uppercase text-muted-foreground">Discounts</p>
                    <p className="text-lg font-bold tabular-nums text-cyan-600 dark:text-cyan-400">{formatCurrency(totalDisc, "INR")}</p>
                  </div>
                  <div className="glass-surface rounded-[16px] p-3.5">
                    <p className="text-[10px] uppercase text-muted-foreground">Revenue</p>
                    <p className="text-lg font-bold tabular-nums">{formatCurrency(totalRev, "INR")}</p>
                  </div>
                </div>

                {/* Toolbar & Table */}
                <div className="glass-surface rounded-[20px] p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <Input
                        value={couponSearch}
                        onChange={(e) => setCouponSearch(e.target.value)}
                        placeholder="Search code or name..."
                        className="h-8 w-52 text-xs"
                      />
                      <select
                        value={couponStatusFilter}
                        onChange={(e) => setCouponStatusFilter(e.target.value)}
                        className="h-8 rounded-md border border-input bg-background px-2 text-xs"
                      >
                        <option value="all">All statuses</option>
                        <option value="active">Active</option>
                        <option value="scheduled">Scheduled</option>
                        <option value="inactive">Inactive</option>
                        <option value="expired">Expired</option>
                        <option value="exhausted">Exhausted</option>
                      </select>
                    </div>
                    <Button
                      size="sm"
                      className="h-8 text-xs gap-1.5"
                      onClick={() => {
                        resetCouponForm();
                        setCouponModalOpen(true);
                      }}
                    >
                      <Plus className="size-3.5" /> Create Coupon
                    </Button>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-xs">
                      <thead className="border-b border-border text-left text-muted-foreground">
                        <tr>
                          <th className="py-2 pr-3">Code</th>
                          <th className="py-2 px-2">Name</th>
                          <th className="py-2 px-2">Discount</th>
                          <th className="py-2 px-2">Redemptions</th>
                          <th className="py-2 px-2">Revenue</th>
                          <th className="py-2 px-2">Expires</th>
                          <th className="py-2 px-2">Status</th>
                          <th className="py-2 pl-2 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border/60">
                        {filtered.length === 0 ? (
                          <tr>
                            <td colSpan={8} className="py-8 text-center text-muted-foreground">
                              No coupons match your filter.
                            </td>
                          </tr>
                        ) : (
                          filtered.map((c) => (
                            <tr key={c.id}>
                              <td className="py-2.5 pr-3">
                                <button
                                  type="button"
                                  title="Copy code"
                                  onClick={() => {
                                    navigator.clipboard?.writeText(c.code);
                                    toast.success(`Copied ${c.code}`);
                                  }}
                                  className="font-mono font-semibold text-primary hover:underline"
                                >
                                  {c.code}
                                </button>
                              </td>
                              <td className="py-2 px-2">{c.name}</td>
                              <td className="py-2 px-2 tabular-nums">
                                {c.discount_type === "percentage"
                                  ? `${c.discount_value}%`
                                  : c.discount_type === "fixed"
                                  ? formatCurrency(c.discount_value, c.currency)
                                  : "100% Free"}
                              </td>
                              <td className="py-2 px-2 tabular-nums">
                                {c.redemption_count} / {c.total_redemption_limit ?? "∞"}
                              </td>
                              <td className="py-2 px-2 tabular-nums">
                                {formatCurrency(c.total_revenue_minor || 0, c.currency)}
                              </td>
                              <td className="py-2 px-2 text-[11px] tabular-nums text-muted-foreground">
                                {c.expires_at ? new Date(c.expires_at).toLocaleDateString() : "Never"}
                              </td>
                              <td className="py-2 px-2">
                                <Badge variant={(c.status || (c.is_active ? "active" : "inactive")) === "active" ? "default" : "secondary"} className="text-[10px] capitalize">
                                  {c.status || (c.is_active ? "active" : "inactive")}
                                </Badge>
                              </td>
                              <td className="py-2 pl-2 text-right whitespace-nowrap">
                                <div className="inline-flex items-center gap-1">
                                  <Button variant="outline" size="sm" className="h-7 px-2 text-[10px]" onClick={() => handleViewRedemptions(c)}>
                                    History
                                  </Button>
                                  <Button variant="outline" size="sm" className="h-7 px-2 text-[10px]" onClick={() => openEditCoupon(c)}>
                                    Edit
                                  </Button>
                                  <Button variant="outline" size="sm" className="h-7 px-2 text-[10px]" onClick={() => handleToggleCoupon(c)}>
                                    {c.is_active ? "Disable" : "Enable"}
                                  </Button>
                                  <Button variant="outline" size="sm" className="h-7 px-2 text-[10px]" onClick={() => handleDuplicateCoupon(c)}>
                                    Dup
                                  </Button>
                                  {c.redemption_count === 0 && (
                                    <Button variant="outline" size="sm" className="h-7 px-2 text-[10px] text-red-600 dark:text-red-400" onClick={() => handleDeleteCoupon(c)}>
                                      Del
                                    </Button>
                                  )}
                                </div>
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Create / Edit Coupon Modal */}
                {couponModalOpen && (
                  <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-4">
                    <form
                      onSubmit={handleSaveCoupon}
                      className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl border border-white/15 bg-[#0B1220] text-[#F8FAFC] p-6 shadow-2xl space-y-4"
                    >
                      <div className="flex items-center justify-between">
                        <h3 className="text-base font-semibold">
                          {editingCouponId ? "Edit Coupon" : "Create Coupon"}
                        </h3>
                        <Button type="button" variant="ghost" size="sm" onClick={() => setCouponModalOpen(false)}>
                          Close
                        </Button>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                        <div className="space-y-1">
                          <Label className="text-[11px]">Coupon Name</Label>
                          <Input value={newCouponName} onChange={(e) => setNewCouponName(e.target.value)} required className="h-9 text-xs bg-white/5" />
                        </div>
                        <div className="space-y-1">
                          <Label className="text-[11px]">Coupon Code</Label>
                          <div className="flex gap-1.5">
                            <Input
                              value={newCouponCode}
                              onChange={(e) => setNewCouponCode(e.target.value.toUpperCase())}
                              disabled={Boolean(editingCouponId)}
                              required
                              className="h-9 text-xs font-mono uppercase bg-white/5"
                            />
                            {!editingCouponId && (
                              <Button type="button" variant="outline" size="sm" className="h-9 text-[10px] shrink-0" onClick={handleGenerateCouponCode}>
                                Auto
                              </Button>
                            )}
                          </div>
                        </div>
                        <div className="space-y-1">
                          <Label className="text-[11px]">Discount Type</Label>
                          <select
                            value={newCouponType}
                            onChange={(e) => setNewCouponType(e.target.value)}
                            className="h-9 w-full rounded-md border border-white/15 bg-[#0F172A] px-2 text-xs"
                          >
                            <option value="percentage">Percentage (%)</option>
                            <option value="fixed">Fixed Amount (INR)</option>
                            <option value="free_access">100% Complimentary</option>
                          </select>
                        </div>
                        <div className="space-y-1">
                          <Label className="text-[11px]">Discount Value</Label>
                          <Input
                            type="number"
                            min="0"
                            disabled={newCouponType === "free_access"}
                            value={newCouponType === "free_access" ? "100" : newCouponValue}
                            onChange={(e) => setNewCouponValue(e.target.value)}
                            required
                            className="h-9 text-xs bg-white/5"
                          />
                        </div>
                        <div className="space-y-1">
                          <Label className="text-[11px]">Max Total Redemptions (blank = unlimited)</Label>
                          <Input type="number" min="1" value={newCouponTotalLimit} onChange={(e) => setNewCouponTotalLimit(e.target.value)} className="h-9 text-xs bg-white/5" />
                        </div>
                        <div className="space-y-1">
                          <Label className="text-[11px]">Max Per Customer</Label>
                          <Input type="number" min="1" value={newCouponPerUserLimit} onChange={(e) => setNewCouponPerUserLimit(e.target.value)} className="h-9 text-xs bg-white/5" />
                        </div>
                        <div className="space-y-1">
                          <Label className="text-[11px]">Min Purchase (INR)</Label>
                          <Input type="number" min="0" value={newCouponMinPurchase} onChange={(e) => setNewCouponMinPurchase(e.target.value)} className="h-9 text-xs bg-white/5" />
                        </div>
                        <div className="space-y-1">
                          <Label className="text-[11px]">Max Discount Cap (INR, optional)</Label>
                          <Input type="number" min="0" value={newCouponMaxDiscount} onChange={(e) => setNewCouponMaxDiscount(e.target.value)} className="h-9 text-xs bg-white/5" />
                        </div>
                        <div className="space-y-1">
                          <Label className="text-[11px]">Customer Eligibility</Label>
                          <select
                            value={newCouponSegment}
                            onChange={(e) => setNewCouponSegment(e.target.value)}
                            className="h-9 w-full rounded-md border border-white/15 bg-[#0F172A] px-2 text-xs"
                          >
                            <option value="all">All Eligible Customers</option>
                            <option value="new_customers">New Customers Only</option>
                            <option value="existing_customers">Existing Customers Only</option>
                          </select>
                        </div>
                        <div className="space-y-1">
                          <Label className="text-[11px]">Discount Duration</Label>
                          <select
                            value={newCouponDuration}
                            onChange={(e) => setNewCouponDuration(e.target.value)}
                            className="h-9 w-full rounded-md border border-white/15 bg-[#0F172A] px-2 text-xs"
                          >
                            <option value="first_payment">First Billing Cycle Only</option>
                            <option value="recurring">Recurring</option>
                          </select>
                        </div>
                        <div className="space-y-1">
                          <Label className="text-[11px]">Start Date (optional)</Label>
                          <Input type="datetime-local" value={newCouponStarts} onChange={(e) => setNewCouponStarts(e.target.value)} className="h-9 text-xs bg-white/5" />
                        </div>
                        <div className="space-y-1">
                          <Label className="text-[11px]">Expiry Date (optional)</Label>
                          <Input type="datetime-local" value={newCouponExpires} onChange={(e) => setNewCouponExpires(e.target.value)} className="h-9 text-xs bg-white/5" />
                        </div>
                        <div className="space-y-1 sm:col-span-2">
                          <Label className="text-[11px]">Public Promotional Description</Label>
                          <Input value={newCouponPublicDesc} onChange={(e) => setNewCouponPublicDesc(e.target.value)} placeholder="Limited-time launch discount" className="h-9 text-xs bg-white/5" />
                        </div>
                      </div>

                      {/* Live ₹499 Discount Preview */}
                      <div className="rounded-xl border border-cyan-500/30 bg-cyan-500/10 p-3 text-xs flex flex-wrap items-center justify-between gap-2 tabular-nums">
                        <span className="text-cyan-200 font-medium">Live preview on ₹499 monthly plan:</span>
                        <span>
                          Original {formatCurrency(previewOrig, "INR")} − Discount {formatCurrency(previewDisc, "INR")} ={" "}
                          <strong className="text-emerald-300">{formatCurrency(previewFinal, "INR")} payable</strong>
                        </span>
                      </div>

                      <div className="flex justify-end gap-2 pt-2">
                        <Button type="button" variant="outline" size="sm" onClick={() => setCouponModalOpen(false)}>
                          Cancel
                        </Button>
                        <Button type="submit" size="sm" disabled={creatingCoupon}>
                          {creatingCoupon && <Loader2 className="mr-1.5 size-3.5 animate-spin" />}
                          {editingCouponId ? "Save Coupon" : "Create Coupon"}
                        </Button>
                      </div>
                    </form>
                  </div>
                )}

                {/* Redemption History Modal */}
                {redemptionCoupon && (
                  <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-4">
                    <div className="w-full max-w-3xl max-h-[85vh] overflow-y-auto rounded-2xl border border-white/15 bg-[#0B1220] text-[#F8FAFC] p-6 shadow-2xl space-y-4">
                      <div className="flex items-center justify-between gap-3">
                        <div>
                          <h3 className="text-base font-semibold">
                            Redemption History — <span className="font-mono text-cyan-300">{redemptionCoupon.code}</span>
                          </h3>
                          <p className="text-xs text-slate-400">
                            Verified successful redemptions linked to captured payments or complimentary entitlements
                          </p>
                        </div>
                        <div className="flex gap-2">
                          <Button variant="outline" size="sm" onClick={handleExportRedemptionsCsv} className="h-8 text-xs">
                            Export CSV
                          </Button>
                          <Button variant="secondary" size="sm" onClick={() => setRedemptionCoupon(null)} className="h-8 text-xs">
                            Close
                          </Button>
                        </div>
                      </div>

                      {loadingRedemptions ? (
                        <div className="py-10 flex justify-center">
                          <Loader2 className="size-6 animate-spin text-primary" />
                        </div>
                      ) : redemptions.length === 0 ? (
                        <p className="py-8 text-center text-xs text-slate-400">
                          No verified redemptions recorded for {redemptionCoupon.code} yet.
                        </p>
                      ) : (
                        <div className="overflow-x-auto">
                          <table className="w-full text-xs">
                            <thead className="border-b border-white/10 text-left text-slate-400">
                              <tr>
                                <th className="py-2 pr-3">Customer</th>
                                <th className="py-2 px-2">Original</th>
                                <th className="py-2 px-2">Discount</th>
                                <th className="py-2 px-2">Paid</th>
                                <th className="py-2 px-2">Payment ID</th>
                                <th className="py-2 px-2">Status</th>
                                <th className="py-2 pl-2">Date</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-white/5 tabular-nums">
                              {redemptions.map((r) => (
                                <tr key={r.id}>
                                  <td className="py-2 pr-3">
                                    <div className="font-medium">{r.customer_name || "Customer"}</div>
                                    <div className="text-[11px] text-slate-400">{r.customer_email}</div>
                                  </td>
                                  <td className="py-2 px-2">{formatCurrency(r.original_minor, r.currency)}</td>
                                  <td className="py-2 px-2 text-emerald-400">-{formatCurrency(r.discount_minor, r.currency)}</td>
                                  <td className="py-2 px-2 font-semibold">{formatCurrency(r.final_minor, r.currency)}</td>
                                  <td className="py-2 px-2 font-mono text-[10px]">{r.provider_payment_id || "—"}</td>
                                  <td className="py-2 px-2 capitalize">{r.payment_status}</td>
                                  <td className="py-2 pl-2 text-[11px] text-slate-400">{new Date(r.redeemed_at).toLocaleString()}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })()}

          {tab === "campaigns" && (() => {
            const totalActive = analytics.filter((a) => a.status === "active").length;
            const totalImpr = analytics.reduce((s, a) => s + a.impressions, 0);
            const totalClaims = analytics.reduce((s, a) => s + a.claims, 0);
            const totalPurchases = analytics.reduce((s, a) => s + a.purchases, 0);
            const totalRev = analytics.reduce((s, a) => s + a.revenue_minor, 0);
            const totalDisc = analytics.reduce((s, a) => s + a.discount_minor, 0);
            const overallConv = totalImpr > 0 ? ((totalPurchases / totalImpr) * 100).toFixed(2) : "0.00";
            return (
              <div className="space-y-5">
                {/* 7 Summary KPI Cards */}
                <div className="grid grid-cols-2 md:grid-cols-4 xl:grid-cols-7 gap-3">
                  <div className="glass-surface rounded-[16px] p-3.5">
                    <p className="text-[10px] uppercase text-muted-foreground">Active</p>
                    <p className="text-lg font-bold tabular-nums text-emerald-600 dark:text-emerald-400">{totalActive}</p>
                  </div>
                  <div className="glass-surface rounded-[16px] p-3.5">
                    <p className="text-[10px] uppercase text-muted-foreground">Impressions</p>
                    <p className="text-lg font-bold tabular-nums">{totalImpr}</p>
                  </div>
                  <div className="glass-surface rounded-[16px] p-3.5">
                    <p className="text-[10px] uppercase text-muted-foreground">Claims</p>
                    <p className="text-lg font-bold tabular-nums text-cyan-600 dark:text-cyan-400">{totalClaims}</p>
                  </div>
                  <div className="glass-surface rounded-[16px] p-3.5">
                    <p className="text-[10px] uppercase text-muted-foreground">Purchases</p>
                    <p className="text-lg font-bold tabular-nums text-emerald-600 dark:text-emerald-400">{totalPurchases}</p>
                  </div>
                  <div className="glass-surface rounded-[16px] p-3.5">
                    <p className="text-[10px] uppercase text-muted-foreground">Conv. Rate</p>
                    <p className="text-lg font-bold tabular-nums">{overallConv}%</p>
                  </div>
                  <div className="glass-surface rounded-[16px] p-3.5">
                    <p className="text-[10px] uppercase text-muted-foreground">Revenue</p>
                    <p className="text-lg font-bold tabular-nums">{formatCurrency(totalRev, "INR")}</p>
                  </div>
                  <div className="glass-surface rounded-[16px] p-3.5">
                    <p className="text-[10px] uppercase text-muted-foreground">Discounts</p>
                    <p className="text-lg font-bold tabular-nums text-amber-600 dark:text-amber-400">{formatCurrency(totalDisc, "INR")}</p>
                  </div>
                </div>

                {/* Professional Create / Edit Campaign Form */}
                <form onSubmit={handleSaveCampaign} className="glass-surface rounded-[20px] p-5 space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-semibold">
                      {editingCampId ? "Edit Marketing Campaign" : "Create Marketing Campaign"}
                    </h3>
                    {editingCampId && (
                      <Button type="button" variant="ghost" size="sm" onClick={resetCampForm} className="h-7 text-xs">
                        Cancel Edit
                      </Button>
                    )}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    <div className="space-y-1">
                      <Label className="text-[11px]">Campaign Name</Label>
                      <Input value={newCampName} onChange={(e) => setNewCampName(e.target.value)} placeholder="Pro Launch Offer" required className="h-9 text-xs" />
                    </div>
                    <div className="space-y-1 lg:col-span-2">
                      <Label className="text-[11px]">Popup Headline</Label>
                      <Input value={newCampHeadline} onChange={(e) => setNewCampHeadline(e.target.value)} placeholder="Upgrade to PDFNext Pro today" required className="h-9 text-xs" />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-[11px]">Linked Coupon (drives badge %)</Label>
                      <select
                        value={newCampCouponId}
                        onChange={(e) => setNewCampCouponId(e.target.value)}
                        className="h-9 w-full rounded-md border border-input bg-background px-2 text-xs"
                      >
                        <option value="">No linked coupon</option>
                        {coupons.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.code} ({c.discount_type === "percentage" ? `${c.discount_value}%` : c.discount_type})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="space-y-1 lg:col-span-2">
                      <Label className="text-[11px]">Description</Label>
                      <Input value={newCampDesc} onChange={(e) => setNewCampDesc(e.target.value)} placeholder="Unlock priority processing, 200 MB uploads & Advanced OCR." className="h-9 text-xs" />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-[11px]">Target Audience</Label>
                      <select
                        value={newCampTargeting}
                        onChange={(e) => setNewCampTargeting(e.target.value)}
                        className="h-9 w-full rounded-md border border-input bg-background px-2 text-xs"
                      >
                        <option value="free_and_guests">Free Users &amp; Guests</option>
                        <option value="guests_only">Guests Only</option>
                        <option value="registered_only">Registered Free Users</option>
                        <option value="all">All Eligible Users</option>
                      </select>
                    </div>
                    <div className="space-y-1">
                      <Label className="text-[11px]">Trigger Type</Label>
                      <select
                        value={newCampTrigger}
                        onChange={(e) => setNewCampTrigger(e.target.value)}
                        className="h-9 w-full rounded-md border border-input bg-background px-2 text-xs"
                      >
                        <option value="time_on_site">Time on Site</option>
                        <option value="exit_intent">Exit Intent (Desktop)</option>
                        <option value="page_count">Page Count</option>
                        <option value="after_operation">After PDF Operation</option>
                        <option value="on_limit_reached">On Limit Reached</option>
                      </select>
                    </div>
                    <div className="space-y-1">
                      <Label className="text-[11px]">Delay (sec)</Label>
                      <Input type="number" min="0" value={newCampDelay} onChange={(e) => setNewCampDelay(e.target.value)} className="h-9 text-xs" />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-[11px]">Cooldown (hours)</Label>
                      <Input type="number" min="0" value={newCampCooldown} onChange={(e) => setNewCampCooldown(e.target.value)} className="h-9 text-xs" />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-[11px]">Start Date (optional)</Label>
                      <Input type="datetime-local" value={newCampStarts} onChange={(e) => setNewCampStarts(e.target.value)} className="h-9 text-xs" />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-[11px]">End Date (optional)</Label>
                      <Input type="datetime-local" value={newCampExpires} onChange={(e) => setNewCampExpires(e.target.value)} className="h-9 text-xs" />
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                    <label className="inline-flex items-center gap-2 text-xs text-muted-foreground cursor-pointer">
                      <input type="checkbox" checked={newCampAutoApply} onChange={(e) => setNewCampAutoApply(e.target.checked)} />
                      Auto-apply linked coupon on pricing page
                    </label>
                    <Button type="submit" size="sm" disabled={creatingCamp} className="h-9 text-xs gap-1.5 px-4">
                      {creatingCamp ? <Loader2 className="size-3.5 animate-spin" /> : <Plus className="size-3.5" />}
                      {editingCampId ? "Save Changes" : "Launch Campaign"}
                    </Button>
                  </div>
                </form>

                {/* Campaign Management & Analytics Table */}
                <div className="glass-surface rounded-[20px] p-5 space-y-3 overflow-x-auto">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold flex items-center gap-1.5">
                      <BarChart3 className="size-4 text-primary" />
                      Campaign Management &amp; Live Analytics
                    </h3>
                    <div className="flex gap-1.5">
                      {([null, 7, 30, 90] as Array<number | null>).map((d) => (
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
                        <th className="py-2 px-2">Coupon / Badge</th>
                        <th className="py-2 px-2">Status</th>
                        <th className="py-2 px-2">Impr.</th>
                        <th className="py-2 px-2">Claims</th>
                        <th className="py-2 px-2">Purchases</th>
                        <th className="py-2 px-2">Conv.</th>
                        <th className="py-2 px-2">Revenue</th>
                        <th className="py-2 pl-2 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/60">
                      {analytics.length === 0 ? (
                        <tr>
                          <td colSpan={9} className="py-6 text-center text-muted-foreground">
                            No marketing campaigns yet.
                          </td>
                        </tr>
                      ) : (
                        analytics.map((a) => (
                          <tr key={a.campaign_id}>
                            <td className="py-2.5 pr-3">
                              <div className="font-medium">{a.name}</div>
                              <div className="text-[10px] text-muted-foreground truncate max-w-[180px]">{a.headline}</div>
                            </td>
                            <td className="py-2 px-2">
                              <div className="flex flex-col gap-0.5">
                                {a.coupon_code && (
                                  <span className="font-mono text-[10px] text-cyan-600 dark:text-cyan-400">{a.coupon_code}</span>
                                )}
                                <span className="text-[10px] text-muted-foreground">{a.discount_label || "—"}</span>
                              </div>
                            </td>
                            <td className="py-2 px-2">
                              <Badge
                                variant={a.status === "active" ? "default" : "secondary"}
                                className="text-[10px] capitalize"
                              >
                                {a.status || (a.is_active ? "active" : "paused")}
                              </Badge>
                            </td>
                            <td className="py-2 px-2 tabular-nums">{a.impressions}</td>
                            <td className="py-2 px-2 tabular-nums">{a.claims}</td>
                            <td className="py-2 px-2 tabular-nums text-emerald-600 dark:text-emerald-400">{a.purchases}</td>
                            <td className="py-2 px-2 tabular-nums">{a.conversion_rate}%</td>
                            <td className="py-2 px-2 tabular-nums">{formatCurrency(a.revenue_minor, "INR")}</td>
                            <td className="py-2 pl-2 text-right whitespace-nowrap">
                              <div className="inline-flex items-center gap-1">
                                <Button variant="outline" size="sm" className="h-7 px-2 text-[10px]" onClick={() => startEditCampaign(a)}>
                                  Edit
                                </Button>
                                {a.status === "active" ? (
                                  <Button variant="outline" size="sm" className="h-7 px-2 text-[10px]" onClick={() => handleCampaignAction(a, "pause")}>
                                    Pause
                                  </Button>
                                ) : a.status !== "archived" ? (
                                  <Button variant="outline" size="sm" className="h-7 px-2 text-[10px]" onClick={() => handleCampaignAction(a, "resume")}>
                                    Resume
                                  </Button>
                                ) : null}
                                <Button variant="outline" size="sm" className="h-7 px-2 text-[10px]" onClick={() => handleCampaignAction(a, "duplicate")}>
                                  Duplicate
                                </Button>
                                {a.status !== "archived" && (
                                  <Button variant="outline" size="sm" className="h-7 px-2 text-[10px] text-red-600 dark:text-red-400" onClick={() => handleCampaignAction(a, "archive")}>
                                    Archive
                                  </Button>
                                )}
                              </div>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            );
          })()}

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
