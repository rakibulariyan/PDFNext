"use client";

import React, { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Archive, CheckCircle2, CreditCard, Gift, Loader2, Pencil, Plus, Star } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatCurrency } from "@/lib/utils";

interface AdminPlanRow {
  id: string;
  code: string;
  name: string;
  description?: string | null;
  amount_minor: number;
  monthly_price_minor?: number | null;
  quarterly_price_minor?: number | null;
  annual_price_minor?: number | null;
  currency: string;
  billing_interval: string;
  features: string[];
  entitlements: Record<string, unknown>;
  trial_days: number;
  sort_order: number;
  is_recommended: boolean;
  is_public: boolean;
  is_archived: boolean;
  is_active: boolean;
}

export function AdminPlansManager() {
  const [plans, setPlans] = useState<AdminPlanRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<AdminPlanRow | null>(null);
  const [showCreate, setShowCreate] = useState(false);

  // Create form
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [monthlyInr, setMonthlyInr] = useState("499");
  const [quarterlyInr, setQuarterlyInr] = useState("");
  const [annualInr, setAnnualInr] = useState("");
  const [featuresText, setFeaturesText] = useState("");
  const [sortOrder, setSortOrder] = useState("10");
  const [isRecommended, setIsRecommended] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Complimentary grant form
  const [grantUserId, setGrantUserId] = useState("");
  const [grantPlanCode, setGrantPlanCode] = useState("pro_monthly");
  const [grantDays, setGrantDays] = useState("30");
  const [granting, setGranting] = useState(false);

  const loadPlans = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/v1/admin/plans", { credentials: "include" });
      if (res.ok) setPlans(await res.json());
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadPlans();
  }, [loadPlans]);

  const toMinor = (val: string) => {
    const num = Number(val);
    if (!val.trim() || Number.isNaN(num) || num < 0) return null;
    return Math.round(num * 100);
  };

  const resetForm = () => {
    setCode("");
    setName("");
    setDescription("");
    setMonthlyInr("499");
    setQuarterlyInr("");
    setAnnualInr("");
    setFeaturesText("");
    setSortOrder("10");
    setIsRecommended(false);
    setEditing(null);
    setShowCreate(false);
  };

  const startEdit = (p: AdminPlanRow) => {
    setEditing(p);
    setShowCreate(false);
    setCode(p.code);
    setName(p.name);
    setDescription(p.description || "");
    setMonthlyInr(String((p.monthly_price_minor ?? p.amount_minor) / 100));
    setQuarterlyInr(p.quarterly_price_minor != null ? String(p.quarterly_price_minor / 100) : "");
    setAnnualInr(p.annual_price_minor != null ? String(p.annual_price_minor / 100) : "");
    setFeaturesText((p.features || []).join("\n"));
    setSortOrder(String(p.sort_order ?? 0));
    setIsRecommended(Boolean(p.is_recommended));
  };

  const handleSavePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const monthlyMinor = toMinor(monthlyInr) ?? 0;
      const quarterlyMinor = toMinor(quarterlyInr);
      const annualMinor = toMinor(annualInr);
      const features = featuresText
        .split("\n")
        .map((l) => l.trim())
        .filter(Boolean);

      if (editing) {
        const res = await fetch(`/api/v1/admin/plans/${editing.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({
            name: name.trim(),
            description: description.trim() || null,
            amount_minor: monthlyMinor,
            monthly_price_minor: monthlyMinor,
            quarterly_price_minor: quarterlyMinor,
            annual_price_minor: annualMinor,
            features,
            sort_order: Number(sortOrder) || 0,
            is_recommended: isRecommended,
          }),
        });
        if (!res.ok) throw new Error("Failed to update plan.");
        toast.success("Plan updated. Public /pricing reflects changes immediately.");
      } else {
        const res = await fetch("/api/v1/admin/plans", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({
            code: code.trim().toLowerCase(),
            name: name.trim(),
            description: description.trim() || null,
            amount_minor: monthlyMinor,
            monthly_price_minor: monthlyMinor,
            quarterly_price_minor: quarterlyMinor,
            annual_price_minor: annualMinor,
            currency: "INR",
            billing_interval: "month",
            features,
            entitlements: {
              tier: monthlyMinor > 0 ? "pro" : "free",
              max_file_mb: monthlyMinor > 0 ? 200 : 40,
              retention_hours: monthlyMinor > 0 ? 24 : 1,
              priority_processing: monthlyMinor > 0,
            },
            sort_order: Number(sortOrder) || 0,
            is_recommended: isRecommended,
            is_public: true,
            is_active: true,
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.detail?.error?.message || "Failed to create plan.");
        toast.success(`Plan ${data.code} created.`);
      }
      resetForm();
      loadPlans();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Could not save plan.");
    } finally {
      setSubmitting(false);
    }
  };

  const handlePatchFlag = async (p: AdminPlanRow, patch: Record<string, unknown>, label: string) => {
    const res = await fetch(`/api/v1/admin/plans/${p.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify(patch),
    });
    if (res.ok) {
      toast.success(`${p.name}: ${label}`);
      loadPlans();
    } else {
      toast.error("Update failed.");
    }
  };

  const handleGrantSubscription = async (e: React.FormEvent) => {
    e.preventDefault();
    setGranting(true);
    try {
      const res = await fetch("/api/v1/admin/subscriptions/grant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          user_id: grantUserId.trim(),
          plan_code: grantPlanCode,
          duration_days: Math.max(1, Number(grantDays) || 30),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.detail?.error?.message || "Failed to grant subscription.");
      toast.success("Complimentary subscription granted and logged.");
      setGrantUserId("");
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Could not grant subscription.");
    } finally {
      setGranting(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="glass-surface rounded-[20px] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-[#111827] dark:text-[#F8FAFC]">
              Subscription Plans Management
            </h2>
            <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
              Create, edit, reorder, activate, or archive plans. Changes reflect live on /pricing.
            </p>
          </div>
          <Button
            size="sm"
            className="h-8 text-xs gap-1.5"
            onClick={() => {
              resetForm();
              setShowCreate(true);
            }}
          >
            <Plus className="size-3.5" />
            New Plan
          </Button>
        </div>

        {(showCreate || editing) && (
          <form
            onSubmit={handleSavePlan}
            className="rounded-2xl border border-primary/30 bg-white/80 dark:bg-slate-900/70 p-4 space-y-3"
          >
            <h3 className="text-sm font-semibold">
              {editing ? `Edit Plan: ${editing.code}` : "Create New Plan"}
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {!editing && (
                <div className="space-y-1">
                  <Label className="text-[11px]">Plan Code</Label>
                  <Input value={code} onChange={(e) => setCode(e.target.value)} placeholder="pro_plus" required className="h-9 text-xs font-mono" />
                </div>
              )}
              <div className="space-y-1">
                <Label className="text-[11px]">Display Name</Label>
                <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="PDFNext Pro" required className="h-9 text-xs" />
              </div>
              <div className="space-y-1">
                <Label className="text-[11px]">Sort Order</Label>
                <Input type="number" value={sortOrder} onChange={(e) => setSortOrder(e.target.value)} className="h-9 text-xs" />
              </div>
            </div>
            <div className="space-y-1">
              <Label className="text-[11px]">Description</Label>
              <Input value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Short tagline shown on /pricing" className="h-9 text-xs" />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1">
                <Label className="text-[11px]">Monthly Price (INR)</Label>
                <Input type="number" min="0" value={monthlyInr} onChange={(e) => setMonthlyInr(e.target.value)} required className="h-9 text-xs" />
              </div>
              <div className="space-y-1">
                <Label className="text-[11px]">Quarterly Price (INR)</Label>
                <Input type="number" min="0" value={quarterlyInr} onChange={(e) => setQuarterlyInr(e.target.value)} placeholder="Optional" className="h-9 text-xs" />
              </div>
              <div className="space-y-1">
                <Label className="text-[11px]">Annual Price (INR)</Label>
                <Input type="number" min="0" value={annualInr} onChange={(e) => setAnnualInr(e.target.value)} placeholder="Optional" className="h-9 text-xs" />
              </div>
            </div>
            <div className="space-y-1">
              <Label className="text-[11px]">Features (one per line)</Label>
              <textarea
                rows={4}
                value={featuresText}
                onChange={(e) => setFeaturesText(e.target.value)}
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-xs"
                placeholder="No free-tier hourly cap&#10;Up to 200 MB per file"
              />
            </div>
            <label className="inline-flex items-center gap-2 text-xs cursor-pointer">
              <input
                type="checkbox"
                checked={isRecommended}
                onChange={(e) => setIsRecommended(e.target.checked)}
                className="size-4 accent-primary"
              />
              <span>Mark as Recommended badge</span>
            </label>
            <div className="flex gap-2 pt-1">
              <Button type="submit" size="sm" disabled={submitting} className="h-8 text-xs">
                {submitting && <Loader2 className="mr-1.5 size-3 animate-spin" />}
                {editing ? "Save Changes" : "Create Plan"}
              </Button>
              <Button type="button" variant="outline" size="sm" className="h-8 text-xs" onClick={resetForm}>
                Cancel
              </Button>
            </div>
          </form>
        )}

        {loading ? (
          <div className="flex justify-center py-8">
            <Loader2 className="size-5 animate-spin text-primary" />
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {plans.map((p) => (
              <div
                key={p.id}
                className="rounded-2xl bg-white/70 dark:bg-[#111827]/70 border border-white/80 dark:border-white/10 p-5 flex flex-col gap-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <CreditCard className="size-4 text-primary" />
                      <h3 className="text-sm font-semibold">{p.name}</h3>
                      {p.is_recommended && (
                        <Badge className="text-[10px] gap-0.5 px-1.5 py-0">
                          <Star className="size-2.5" />
                          Top
                        </Badge>
                      )}
                    </div>
                    <p className="text-[11px] font-mono text-muted-foreground">{p.code}</p>
                  </div>
                  <div className="flex gap-1">
                    <Badge variant={p.is_active ? "default" : "secondary"} className="text-[10px]">
                      {p.is_archived ? "Archived" : p.is_active ? "Active" : "Inactive"}
                    </Badge>
                  </div>
                </div>

                <div className="text-xl font-bold tabular-nums">
                  {p.amount_minor === 0
                    ? "Free"
                    : `${formatCurrency(p.monthly_price_minor ?? p.amount_minor, p.currency)} / mo`}
                  {p.annual_price_minor ? (
                    <span className="ml-2 text-xs font-normal text-muted-foreground">
                      ({formatCurrency(p.annual_price_minor, p.currency)} / yr)
                    </span>
                  ) : null}
                </div>

                {p.features && p.features.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {p.features.slice(0, 4).map((f, i) => (
                      <span key={i} className="inline-flex items-center gap-1 rounded-md bg-muted/60 px-2 py-0.5 text-[10px] text-muted-foreground">
                        <CheckCircle2 className="size-2.5 text-primary" />
                        {f}
                      </span>
                    ))}
                  </div>
                )}

                <div className="flex flex-wrap gap-2 pt-1">
                  <Button variant="outline" size="sm" className="h-7 text-[11px] gap-1" onClick={() => startEdit(p)}>
                    <Pencil className="size-3" />
                    Edit
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-7 text-[11px]"
                    onClick={() => handlePatchFlag(p, { is_active: !p.is_active }, p.is_active ? "Deactivated" : "Activated")}
                  >
                    {p.is_active ? "Deactivate" : "Activate"}
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-7 text-[11px] gap-1 text-muted-foreground"
                    onClick={() => handlePatchFlag(p, { is_archived: !p.is_archived, is_public: p.is_archived }, p.is_archived ? "Restored" : "Archived")}
                  >
                    <Archive className="size-3" />
                    {p.is_archived ? "Restore" : "Archive"}
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Complimentary Subscription Grant */}
      <form onSubmit={handleGrantSubscription} className="glass-surface rounded-[20px] p-5 space-y-3">
        <h3 className="text-sm font-semibold flex items-center gap-2">
          <Gift className="size-4 text-primary" />
          Assign Complimentary Subscription
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
          <div className="space-y-1 sm:col-span-2">
            <Label className="text-[11px]">User UUID</Label>
            <Input
              value={grantUserId}
              onChange={(e) => setGrantUserId(e.target.value)}
              placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"
              required
              className="h-9 text-xs font-mono"
            />
          </div>
          <div className="space-y-1">
            <Label className="text-[11px]">Plan Code</Label>
            <Input value={grantPlanCode} onChange={(e) => setGrantPlanCode(e.target.value)} required className="h-9 text-xs font-mono" />
          </div>
          <div className="space-y-1">
            <Label className="text-[11px]">Duration (days)</Label>
            <div className="flex gap-2">
              <Input type="number" min="1" value={grantDays} onChange={(e) => setGrantDays(e.target.value)} required className="h-9 text-xs" />
              <Button type="submit" size="sm" disabled={granting} className="h-9 text-xs shrink-0">
                {granting ? <Loader2 className="size-3.5 animate-spin" /> : "Grant"}
              </Button>
            </div>
          </div>
        </div>
      </form>
    </div>
  );
}
