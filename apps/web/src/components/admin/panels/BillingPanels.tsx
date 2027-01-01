"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { ColumnDef } from "@tanstack/react-table";
import { toast } from "sonner";
import {
  CheckCircle2,
  Clock,
  Download,
  Eye,
  Loader2,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
  TrendingUp,
  UserPlus,
  X,
} from "lucide-react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatCurrency } from "@/lib/utils";
import { GlassDataTable } from "@/components/admin/panels/GlassDataTable";
import { AdminPlansManager } from "@/components/admin/panels/AdminPlansManager";
import type {
  AdminAnalyticsData,
  AdminBillingSummary,
  AdminPaymentItem,
  AdminStats,
  AdminSubscriptionItem,
  PlanItem,
} from "@/components/admin/admin-types";

function paymentStatusBadgeClass(status: string): string {
  switch ((status || "").toLowerCase()) {
    case "captured":
      return "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/20";
    case "created":
    case "pending":
    case "authorized":
      return "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/20";
    case "partially_refunded":
    case "refunded":
      return "bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/20";
    default:
      return "bg-red-500/15 text-red-600 dark:text-red-400 border-red-500/20";
  }
}

function subStatusBadgeClass(status: string): string {
  switch ((status || "").toLowerCase()) {
    case "active":
    case "complimentary":
      return "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/20";
    case "created":
    case "pending":
    case "authenticated":
      return "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/20";
    case "cancelled":
    case "expired":
    case "revoked":
      return "bg-slate-500/15 text-slate-700 dark:text-slate-300 border-slate-500/20";
    default:
      return "bg-red-500/15 text-red-600 dark:text-red-400 border-red-500/20";
  }
}

function formatSourceLabel(source?: string | null, provider?: string | null): string {
  const s = (source || "").toLowerCase();
  if (s === "razorpay_subscription" || s === "subscription") return "Recurring Sub";
  if (s === "complimentary" || provider === "complimentary" || provider === "admin_grant") return "Complimentary";
  if (s === "coupon" || provider === "coupon") return "100% Coupon";
  if (s === "razorpay_order" || s === "order") return "One-Time Order";
  return provider || "Razorpay";
}

function formatPaise(minor: number | null | undefined, currency = "INR"): string {
  return formatCurrency(Number(minor ?? 0), currency);
}

export function PlansPanel({
  plans,
  subscriptions: initialSubscriptions,
}: {
  plans: PlanItem[];
  subscriptions: AdminSubscriptionItem[];
}) {
  const [subscriptions, setSubscriptions] = useState<AdminSubscriptionItem[]>(initialSubscriptions);
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [search, setSearch] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);

  // Searchable customer selector for Assign Complimentary Subscription
  const [custQuery, setCustQuery] = useState("");
  const [custResults, setCustResults] = useState<Array<{ id: string; email: string; name?: string | null }>>([]);
  const [selectedCust, setSelectedCust] = useState<{ id: string; email: string; name?: string | null } | null>(null);
  const [grantPlanCode, setGrantPlanCode] = useState<string>("pro_monthly");
  const [grantDays, setGrantDays] = useState<number>(30);
  const [granting, setGranting] = useState(false);

  useEffect(() => {
    setSubscriptions(initialSubscriptions);
  }, [initialSubscriptions]);

  const reloadSubs = useCallback(async () => {
    const res = await fetch("/api/v1/admin/subscriptions?limit=150", { credentials: "include" });
    if (res.ok) setSubscriptions(await res.json());
  }, []);

  useEffect(() => {
    const t = setTimeout(async () => {
      if (!custQuery.trim()) {
        setCustResults([]);
        return;
      }
      const res = await fetch(
        `/api/v1/admin/customers/search?q=${encodeURIComponent(custQuery.trim())}`,
        { credentials: "include" }
      );
      if (res.ok) setCustResults(await res.json());
    }, 250);
    return () => clearTimeout(t);
  }, [custQuery]);

  const handleGrant = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCust) {
      toast.error("Please search and select a customer first.");
      return;
    }
    setGranting(true);
    try {
      const res = await fetch("/api/v1/admin/subscriptions/grant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          user_id: selectedCust.id,
          plan_code: grantPlanCode,
          duration_days: Number(grantDays) || 30,
        }),
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        throw new Error(d.detail?.error?.message || "Failed to grant subscription.");
      }
      toast.success(`Granted ${grantPlanCode} (${grantDays} days) to ${selectedCust.email}`);
      setSelectedCust(null);
      setCustQuery("");
      await reloadSubs();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to grant subscription.");
    } finally {
      setGranting(false);
    }
  };

  const handleSubAction = async (subId: string, action: "extend" | "cancel" | "revoke", days = 30) => {
    if (!window.confirm(`Confirm ${action} for this subscription?`)) return;
    setBusyId(subId);
    try {
      const res = await fetch(`/api/v1/admin/subscriptions/${subId}/action`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ action, days }),
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        throw new Error(d.detail?.error?.message || `Failed to ${action} subscription.`);
      }
      toast.success(`Subscription ${action} completed.`);
      await reloadSubs();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Action failed.");
    } finally {
      setBusyId(null);
    }
  };

  const filteredSubs = useMemo(() => {
    return subscriptions.filter((s) => {
      if (statusFilter !== "all" && s.status !== statusFilter) return false;
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        const hay = `${s.user_email} ${s.user_name || ""} ${s.plan_name} ${s.coupon_code || ""} ${s.provider_subscription_id}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [subscriptions, statusFilter, search]);

  return (
    <div className="flex flex-col gap-5">
      <AdminPlansManager />

      {/* Assign Complimentary Subscription — searchable customer selector (no manual UUID) */}
      <div className="glass-surface rounded-[20px] p-5 flex flex-col gap-4">
        <div className="flex items-center gap-2">
          <UserPlus className="size-4 text-[#2563EB] dark:text-[#38BDF8]" />
          <div>
            <h3 className="text-sm font-semibold text-[#111827] dark:text-[#F8FAFC]">
              Assign Complimentary Subscription
            </h3>
            <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
              Search by customer name or email (no raw UUID required)
            </p>
          </div>
        </div>
        <form onSubmit={handleGrant} className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
          <div className="md:col-span-5 relative">
            <label className="text-[11px] font-medium text-[#64748B] dark:text-[#94A3B8]">Customer</label>
            {selectedCust ? (
              <div className="mt-1 h-9 px-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 flex items-center justify-between gap-2 text-xs">
                <span className="truncate font-medium text-[#111827] dark:text-[#F8FAFC]">
                  {selectedCust.name ? `${selectedCust.name} (${selectedCust.email})` : selectedCust.email}
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedCust(null)}
                  className="text-[#64748B] hover:text-red-500"
                >
                  <X className="size-3.5" />
                </button>
              </div>
            ) : (
              <>
                <div className="relative mt-1">
                  <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 size-3.5 text-[#64748B]" />
                  <Input
                    value={custQuery}
                    onChange={(e) => setCustQuery(e.target.value)}
                    placeholder="Search name or email..."
                    className="h-9 pl-8 rounded-xl text-xs"
                  />
                </div>
                {custResults.length > 0 && (
                  <div className="absolute z-30 mt-1 w-full rounded-xl border border-white/15 bg-[#0F172A] shadow-xl max-h-48 overflow-y-auto">
                    {custResults.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => {
                          setSelectedCust(c);
                          setCustResults([]);
                        }}
                        className="w-full px-3 py-2 text-left text-xs hover:bg-white/10 flex flex-col"
                      >
                        <span className="font-medium text-white">{c.name || "Customer"}</span>
                        <span className="text-[11px] text-slate-400">{c.email}</span>
                      </button>
                    ))}
                  </div>
                )}
              </>
            )}
          </div>
          <div className="md:col-span-3">
            <label className="text-[11px] font-medium text-[#64748B] dark:text-[#94A3B8]">Plan</label>
            <select
              value={grantPlanCode}
              onChange={(e) => setGrantPlanCode(e.target.value)}
              className="mt-1 h-9 w-full rounded-xl border border-slate-200 dark:border-white/10 bg-white/80 dark:bg-[#0B1220] px-3 text-xs"
            >
              {(plans.length ? plans : [{ code: "pro_monthly", name: "PDFNext Pro" }]).map((p) => (
                <option key={p.code} value={p.code}>
                  {p.name} ({p.code})
                </option>
              ))}
            </select>
          </div>
          <div className="md:col-span-2">
            <label className="text-[11px] font-medium text-[#64748B] dark:text-[#94A3B8]">Duration (days)</label>
            <Input
              type="number"
              min={1}
              max={3650}
              value={grantDays}
              onChange={(e) => setGrantDays(Number(e.target.value))}
              className="mt-1 h-9 rounded-xl text-xs"
            />
          </div>
          <div className="md:col-span-2">
            <Button
              type="submit"
              disabled={granting || !selectedCust}
              className="h-9 w-full rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold"
            >
              {granting && <Loader2 className="mr-1.5 size-3.5 animate-spin" />}
              Assign Plan
            </Button>
          </div>
        </form>
      </div>

      {/* Dedicated Customer Subscriptions Table */}
      <div className="glass-surface rounded-[20px] p-5 flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-[#111827] dark:text-[#F8FAFC]">
              Customer Subscriptions
            </h3>
            <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
              Authoritative PostgreSQL entitlements distinguishing orders, recurring plans, and complimentary grants
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter email, coupon, ID..."
              className="h-8 w-48 rounded-lg text-xs"
            />
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="h-8 rounded-lg border border-slate-200 dark:border-white/10 bg-white/80 dark:bg-[#0B1220] px-2.5 text-xs"
            >
              <option value="all">All statuses</option>
              <option value="active">Active</option>
              <option value="created">Created (unpaid)</option>
              <option value="expired">Expired</option>
              <option value="cancelled">Cancelled</option>
              <option value="revoked">Revoked</option>
            </select>
            <Button variant="outline" size="sm" onClick={reloadSubs} className="h-8 rounded-lg text-xs">
              <RefreshCw className="size-3.5 mr-1" /> Refresh
            </Button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-slate-200/70 dark:border-white/10 text-left text-[11px] uppercase tracking-wider text-[#64748B] dark:text-[#94A3B8]">
                <th className="py-2.5 pr-3">Customer</th>
                <th className="py-2.5 pr-3">Plan</th>
                <th className="py-2.5 pr-3">Source</th>
                <th className="py-2.5 pr-3">Paid / Orig</th>
                <th className="py-2.5 pr-3">Coupon</th>
                <th className="py-2.5 pr-3">Status</th>
                <th className="py-2.5 pr-3">Expiry</th>
                <th className="py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/50 dark:divide-white/[0.06]">
              {filteredSubs.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-[#64748B] dark:text-[#94A3B8]">
                    No matching subscriptions found.
                  </td>
                </tr>
              ) : (
                filteredSubs.map((sub) => (
                  <tr key={sub.id} className="hover:bg-slate-50/50 dark:hover:bg-white/[0.03]">
                    <td className="py-2.5 pr-3">
                      <div className="font-medium text-[#111827] dark:text-[#F8FAFC]">{sub.user_name || "Customer"}</div>
                      <div className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">{sub.user_email}</div>
                    </td>
                    <td className="py-2.5 pr-3">
                      <div className="font-medium">{sub.plan_name}</div>
                      <div className="font-mono text-[10px] text-[#64748B] dark:text-[#94A3B8] truncate max-w-[160px]" title={sub.provider_subscription_id}>
                        {sub.provider_subscription_id}
                      </div>
                    </td>
                    <td className="py-2.5 pr-3">
                      <div className="flex flex-col gap-0.5">
                        <span className="text-[11px]">{formatSourceLabel(sub.source_type, sub.provider)}</span>
                        <span className="text-[10px] text-[#64748B] dark:text-[#94A3B8]">
                          {sub.auto_renew ? "Auto-renew ON" : "Fixed term"}
                        </span>
                      </div>
                    </td>
                    <td className="py-2.5 pr-3 tabular-nums">
                      <div className="font-semibold">
                        {sub.paid_amount_minor != null ? formatPaise(sub.paid_amount_minor, sub.currency) : "—"}
                      </div>
                      <div className="text-[10px] text-[#64748B] dark:text-[#94A3B8]">
                        Orig: {formatPaise(sub.original_amount_minor ?? sub.amount_minor, sub.currency)}
                      </div>
                    </td>
                    <td className="py-2.5 pr-3">
                      {sub.coupon_code ? (
                        <Badge variant="outline" className="font-mono text-[10px] border-cyan-500/30 text-cyan-700 dark:text-cyan-300">
                          {sub.coupon_code}
                        </Badge>
                      ) : (
                        <span className="text-[#64748B]">—</span>
                      )}
                    </td>
                    <td className="py-2.5 pr-3">
                      <Badge variant="outline" className={`text-[10px] capitalize ${subStatusBadgeClass(sub.status)}`}>
                        {sub.status.replace("_", " ")}
                      </Badge>
                    </td>
                    <td className="py-2.5 pr-3 text-[11px] tabular-nums text-[#64748B] dark:text-[#94A3B8]">
                      {sub.current_period_end ? new Date(sub.current_period_end).toLocaleDateString() : "—"}
                    </td>
                    <td className="py-2.5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={busyId === sub.id}
                          onClick={() => handleSubAction(sub.id, "extend", 30)}
                          className="h-7 px-2 text-[10px] rounded-lg"
                        >
                          +30d
                        </Button>
                        {sub.status === "active" && (
                          <Button
                            variant="outline"
                            size="sm"
                            disabled={busyId === sub.id}
                            onClick={() => handleSubAction(sub.id, "revoke")}
                            className="h-7 px-2 text-[10px] rounded-lg text-red-600 dark:text-red-400"
                          >
                            Revoke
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
    </div>
  );
}

export function PaymentsPanel({
  payments: initialPayments,
  externalFilter = "",
}: {
  payments: AdminPaymentItem[];
  externalFilter?: string;
}) {
  const [payments, setPayments] = useState<AdminPaymentItem[]>(initialPayments);
  const [summary, setSummary] = useState<AdminBillingSummary | null>(null);
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [methodFilter, setMethodFilter] = useState<string>("all");
  const [selected, setSelected] = useState<AdminPaymentItem | null>(null);
  const [reconcilingId, setReconcilingId] = useState<string | null>(null);
  const [batchLoading, setBatchLoading] = useState(false);
  const [refunding, setRefunding] = useState(false);

  useEffect(() => {
    setPayments(initialPayments);
  }, [initialPayments]);

  const loadData = useCallback(async () => {
    const [pRes, sRes] = await Promise.all([
      fetch("/api/v1/admin/payments?limit=200", { credentials: "include" }),
      fetch("/api/v1/admin/billing/summary", { credentials: "include" }),
    ]);
    if (pRes.ok) setPayments(await pRes.json());
    if (sRes.ok) setSummary(await sRes.json());
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleReconcile = async (paymentId: string) => {
    setReconcilingId(paymentId);
    try {
      const res = await fetch(`/api/v1/admin/payments/${paymentId}/reconcile`, {
        method: "POST",
        credentials: "include",
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.detail?.error?.message || "Reconciliation failed.");
      }
      if (data.reconciled) {
        toast.success(`Synced with Razorpay (${data.razorpay_status || "updated"}).`);
      } else {
        toast.message(data.reason || "No updates found in Razorpay.");
      }
      await loadData();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Could not verify with Razorpay.");
    } finally {
      setReconcilingId(null);
    }
  };

  const handleBatchReconcile = async () => {
    setBatchLoading(true);
    try {
      const res = await fetch("/api/v1/admin/payments/reconcile-pending", {
        method: "POST",
        credentials: "include",
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.detail?.error?.message || "Batch reconcile failed.");
      toast.success(`Checked ${data.checked} pending orders • Reconciled ${data.reconciled}.`);
      await loadData();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Batch reconcile failed.");
    } finally {
      setBatchLoading(false);
    }
  };

  const handleRefund = async (payment: AdminPaymentItem) => {
    const refundable = payment.amount_minor - (payment.refund_amount_minor ?? 0);
    if (!window.confirm(`Initiate full remaining refund of ${formatPaise(refundable, payment.currency)} for ${payment.user_email}?`)) {
      return;
    }
    setRefunding(true);
    try {
      const res = await fetch(`/api/v1/admin/payments/${payment.id}/refund`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ amount_minor: refundable, reason: "Admin dashboard refund" }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.detail?.error?.message || "Refund failed.");
      toast.success(`Refund initiated (${data.refund_id || data.status}).`);
      setSelected(null);
      await loadData();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Refund failed.");
    } finally {
      setRefunding(false);
    }
  };

  const filteredPayments = useMemo(() => {
    return payments.filter((p) => {
      if (statusFilter !== "all" && p.status !== statusFilter) return false;
      if (methodFilter !== "all" && (p.payment_method || "") !== methodFilter) return false;
      return true;
    });
  }, [payments, statusFilter, methodFilter]);

  const handleExportCsv = () => {
    const headers = [
      "Customer",
      "Plan",
      "Order ID",
      "Payment ID",
      "Original (INR)",
      "Coupon",
      "Discount (INR)",
      "Paid (INR)",
      "Method",
      "Status",
      "Date",
    ];
    const rows = filteredPayments.map((p) => [
      p.user_email,
      p.plan_name || "",
      p.provider_order_id || "",
      p.provider_payment_id || "",
      ((p.original_amount_minor ?? p.amount_minor) / 100).toFixed(2),
      p.coupon_code || "",
      ((p.discount_minor ?? 0) / 100).toFixed(2),
      (p.amount_minor / 100).toFixed(2),
      p.payment_method || "",
      p.status,
      p.created_at,
    ]);
    const csv = [headers, ...rows].map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `pdfnext-payments-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const columns = useMemo<ColumnDef<AdminPaymentItem>[]>(
    () => [
      {
        accessorKey: "user_email",
        header: "Customer",
        cell: ({ row }) => (
          <div className="min-w-[140px]">
            <div className="font-medium text-[#111827] dark:text-[#F8FAFC] truncate">
              {row.original.user_name || row.original.user_email}
            </div>
            <div className="text-[11px] text-[#64748B] dark:text-[#94A3B8] truncate">
              {row.original.user_email}
            </div>
          </div>
        ),
      },
      {
        accessorKey: "plan_name",
        header: "Plan",
        cell: ({ row }) => (
          <span className="text-xs">{row.original.plan_name || "—"}</span>
        ),
      },
      {
        accessorKey: "provider_order_id",
        header: "Order ID",
        cell: ({ row }) => (
          <span className="font-mono text-[11px] text-[#64748B] dark:text-[#94A3B8]">
            {row.original.provider_order_id || "—"}
          </span>
        ),
      },
      {
        accessorKey: "provider_payment_id",
        header: "Payment ID",
        cell: ({ row }) => (
          <span className="font-mono text-[11px] text-[#111827] dark:text-[#E2E8F0]">
            {row.original.provider_payment_id || "—"}
          </span>
        ),
      },
      {
        accessorKey: "original_amount_minor",
        header: "Original",
        cell: ({ row }) => (
          <span className="tabular-nums text-[11px] text-[#64748B] dark:text-[#94A3B8]">
            {formatPaise(row.original.original_amount_minor ?? row.original.amount_minor, row.original.currency)}
          </span>
        ),
      },
      {
        accessorKey: "coupon_code",
        header: "Coupon",
        cell: ({ row }) =>
          row.original.coupon_code ? (
            <Badge variant="outline" className="font-mono text-[10px] border-cyan-500/30 text-cyan-700 dark:text-cyan-300">
              {row.original.coupon_code}
            </Badge>
          ) : (
            <span className="text-[#64748B]">—</span>
          ),
      },
      {
        accessorKey: "discount_minor",
        header: "Discount",
        cell: ({ row }) => (
          <span className="tabular-nums text-[11px] text-emerald-600 dark:text-emerald-400">
            {(row.original.discount_minor ?? 0) > 0
              ? `-${formatPaise(row.original.discount_minor, row.original.currency)}`
              : "—"}
          </span>
        ),
      },
      {
        accessorKey: "amount_minor",
        header: "Paid",
        cell: ({ row }) => (
          <span className="font-semibold tabular-nums">
            {formatPaise(row.original.amount_minor, row.original.currency)}
          </span>
        ),
      },
      {
        accessorKey: "payment_method",
        header: "Method",
        cell: ({ row }) => (
          <span className="text-[11px] uppercase text-[#64748B] dark:text-[#94A3B8]">
            {row.original.payment_method || "—"}
          </span>
        ),
      },
      {
        accessorKey: "status",
        header: "Status",
        cell: ({ row }) => (
          <Badge variant="outline" className={`text-[10px] capitalize ${paymentStatusBadgeClass(row.original.status)}`}>
            {row.original.status.replace("_", " ")}
          </Badge>
        ),
      },
      {
        accessorKey: "created_at",
        header: "Date",
        cell: ({ row }) => (
          <span className="text-[11px] text-[#64748B] dark:text-[#94A3B8] tabular-nums whitespace-nowrap">
            {new Date(row.original.captured_at || row.original.created_at).toLocaleString()}
          </span>
        ),
      },
      {
        id: "actions",
        header: "Actions",
        cell: ({ row }) => (
          <div className="inline-flex items-center gap-1">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setSelected(row.original)}
              className="h-7 px-2 text-[10px] rounded-lg"
            >
              <Eye className="size-3 mr-1" /> View
            </Button>
            {row.original.provider === "razorpay" && !(row.original.provider_order_id || "").startsWith("order_mock_") && (
              <Button
                variant="outline"
                size="sm"
                disabled={reconcilingId === row.original.id}
                onClick={() => handleReconcile(row.original.id)}
                className="h-7 px-2 text-[10px] rounded-lg"
                title="Verify with Razorpay API"
              >
                {reconcilingId === row.original.id ? (
                  <Loader2 className="size-3 animate-spin" />
                ) : (
                  <ShieldCheck className="size-3" />
                )}
              </Button>
            )}
          </div>
        ),
      },
    ],
    [reconcilingId]
  );

  const cur = summary?.currency || "INR";

  return (
    <div className="flex flex-col gap-5">
      {/* 9 Authoritative Revenue & Payment KPI Cards */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-3">
        <div className="glass-surface rounded-[16px] p-4">
          <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">Captured Revenue</p>
          <p className="text-lg font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
            {formatPaise(summary?.total_captured_revenue_minor ?? 0, cur)}
          </p>
        </div>
        <div className="glass-surface rounded-[16px] p-4">
          <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">Gross Order Value</p>
          <p className="text-lg font-bold tabular-nums">{formatPaise(summary?.gross_order_value_minor ?? 0, cur)}</p>
        </div>
        <div className="glass-surface rounded-[16px] p-4">
          <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">Total Discounts</p>
          <p className="text-lg font-bold tabular-nums text-cyan-600 dark:text-cyan-400">
            {formatPaise(summary?.total_discounts_minor ?? 0, cur)}
          </p>
        </div>
        <div className="glass-surface rounded-[16px] p-4">
          <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">Total Refunds</p>
          <p className="text-lg font-bold tabular-nums text-red-600 dark:text-red-400">
            {formatPaise(summary?.total_refunds_minor ?? 0, cur)}
          </p>
        </div>
        <div className="glass-surface rounded-[16px] p-4">
          <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">Net Revenue</p>
          <p className="text-lg font-bold tabular-nums">{formatPaise(summary?.net_revenue_minor ?? 0, cur)}</p>
        </div>
        <div className="glass-surface rounded-[16px] p-4">
          <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">Avg Transaction</p>
          <p className="text-lg font-bold tabular-nums">{formatPaise(summary?.avg_transaction_value_minor ?? 0, cur)}</p>
        </div>
        <div className="glass-surface rounded-[16px] p-4 flex items-center justify-between">
          <div>
            <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">Successful</p>
            <p className="text-lg font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
              {summary?.successful_payments ?? 0}
            </p>
          </div>
          <CheckCircle2 className="size-4 text-emerald-500/70" />
        </div>
        <div className="glass-surface rounded-[16px] p-4 flex items-center justify-between">
          <div>
            <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">Pending / Unpaid</p>
            <p className="text-lg font-bold tabular-nums text-amber-600 dark:text-amber-400">
              {summary?.pending_payments ?? 0}
            </p>
          </div>
          <Clock className="size-4 text-amber-500/70" />
        </div>
        <div className="glass-surface rounded-[16px] p-4">
          <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">Failed / Expired</p>
          <p className="text-lg font-bold tabular-nums text-red-600 dark:text-red-400">
            {summary?.failed_payments ?? 0}
          </p>
        </div>
      </div>

      {/* Main Payments Table */}
      <div className="glass-surface rounded-[20px] p-5 flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-[#111827] dark:text-[#F8FAFC]">
              Payments &amp; Transactions
            </h2>
            <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
              Unified authoritative ledger synced with Razorpay Orders, Webhooks, and Coupon Redemptions
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="h-8 rounded-lg border border-slate-200 dark:border-white/10 bg-white/80 dark:bg-[#0B1220] px-2.5 text-xs"
            >
              <option value="all">All statuses</option>
              <option value="captured">Captured</option>
              <option value="created">Created (unpaid)</option>
              <option value="pending">Pending</option>
              <option value="authorized">Authorized</option>
              <option value="failed">Failed</option>
              <option value="partially_refunded">Partially Refunded</option>
              <option value="refunded">Refunded</option>
            </select>
            <select
              value={methodFilter}
              onChange={(e) => setMethodFilter(e.target.value)}
              className="h-8 rounded-lg border border-slate-200 dark:border-white/10 bg-white/80 dark:bg-[#0B1220] px-2.5 text-xs"
            >
              <option value="all">All methods</option>
              <option value="upi">UPI</option>
              <option value="card">Card</option>
              <option value="netbanking">Netbanking</option>
              <option value="wallet">Wallet</option>
            </select>
            <Button
              variant="outline"
              size="sm"
              disabled={batchLoading}
              onClick={handleBatchReconcile}
              className="h-8 rounded-lg text-xs"
            >
              {batchLoading ? <Loader2 className="size-3.5 mr-1 animate-spin" /> : <RefreshCw className="size-3.5 mr-1" />}
              Reconcile Pending
            </Button>
            <Button variant="outline" size="sm" onClick={handleExportCsv} className="h-8 rounded-lg text-xs">
              <Download className="size-3.5 mr-1" /> CSV
            </Button>
          </div>
        </div>

        <GlassDataTable
          columns={columns}
          data={filteredPayments}
          searchPlaceholder="Search email, order ID, payment ID, coupon..."
          emptyMessage="No payment transactions match the selected filters."
          externalFilter={externalFilter}
        />
      </div>

      {/* Transaction Details Modal */}
      {selected && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-4">
          <div className="w-full max-w-lg rounded-2xl border border-white/15 bg-[#0B1220] text-[#F8FAFC] p-6 shadow-2xl flex flex-col gap-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-semibold">Transaction Details</h3>
                <p className="font-mono text-[11px] text-slate-400">{selected.id}</p>
              </div>
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:text-white hover:bg-white/10"
              >
                <X className="size-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="rounded-xl bg-white/[0.04] p-3">
                <p className="text-[10px] uppercase text-slate-400">Customer</p>
                <p className="font-medium mt-0.5">{selected.user_name || "Customer"}</p>
                <p className="text-[11px] text-slate-400">{selected.user_email}</p>
              </div>
              <div className="rounded-xl bg-white/[0.04] p-3">
                <p className="text-[10px] uppercase text-slate-400">Status / Verification</p>
                <div className="mt-1 flex flex-wrap gap-1.5">
                  <Badge variant="outline" className={`text-[10px] capitalize ${paymentStatusBadgeClass(selected.status)}`}>
                    {selected.status.replace("_", " ")}
                  </Badge>
                  <Badge variant="outline" className="text-[10px] border-white/15 text-slate-300">
                    {(selected.verification_status || "unverified").replace("_", " ")}
                  </Badge>
                </div>
              </div>
              <div className="rounded-xl bg-white/[0.04] p-3">
                <p className="text-[10px] uppercase text-slate-400">Razorpay Order ID</p>
                <p className="font-mono text-[11px] mt-0.5 break-all">{selected.provider_order_id || "—"}</p>
              </div>
              <div className="rounded-xl bg-white/[0.04] p-3">
                <p className="text-[10px] uppercase text-slate-400">Razorpay Payment ID</p>
                <p className="font-mono text-[11px] mt-0.5 break-all">{selected.provider_payment_id || "—"}</p>
              </div>
              <div className="rounded-xl bg-white/[0.04] p-3 col-span-2 grid grid-cols-4 gap-2 tabular-nums">
                <div>
                  <p className="text-[10px] uppercase text-slate-400">Original</p>
                  <p className="font-semibold">{formatPaise(selected.original_amount_minor ?? selected.amount_minor, selected.currency)}</p>
                </div>
                <div>
                  <p className="text-[10px] uppercase text-slate-400">Coupon</p>
                  <p className="font-mono text-cyan-300">{selected.coupon_code || "—"}</p>
                </div>
                <div>
                  <p className="text-[10px] uppercase text-slate-400">Discount</p>
                  <p className="text-emerald-400">
                    {(selected.discount_minor ?? 0) > 0 ? `-${formatPaise(selected.discount_minor, selected.currency)}` : "—"}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] uppercase text-slate-400">Paid</p>
                  <p className="font-bold text-white">{formatPaise(selected.amount_minor, selected.currency)}</p>
                </div>
              </div>
              {(selected.gateway_fee_minor != null || (selected.refund_amount_minor ?? 0) > 0) && (
                <div className="rounded-xl bg-white/[0.04] p-3 col-span-2 grid grid-cols-3 gap-2 tabular-nums">
                  <div>
                    <p className="text-[10px] uppercase text-slate-400">Gateway Fee</p>
                    <p>{selected.gateway_fee_minor != null ? formatPaise(selected.gateway_fee_minor, selected.currency) : "—"}</p>
                  </div>
                  <div>
                    <p className="text-[10px] uppercase text-slate-400">Gateway Tax</p>
                    <p>{selected.gateway_tax_minor != null ? formatPaise(selected.gateway_tax_minor, selected.currency) : "—"}</p>
                  </div>
                  <div>
                    <p className="text-[10px] uppercase text-slate-400">Refunded</p>
                    <p className="text-sky-300">{formatPaise(selected.refund_amount_minor ?? 0, selected.currency)}</p>
                  </div>
                </div>
              )}
              {selected.error_description && (
                <div className="rounded-xl bg-red-500/10 border border-red-500/20 p-3 col-span-2 text-red-300 text-[11px]">
                  {selected.error_description}
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-white/10">
              {selected.provider === "razorpay" && !(selected.provider_order_id || "").startsWith("order_mock_") && (
                <Button
                  variant="outline"
                  size="sm"
                  disabled={reconcilingId === selected.id}
                  onClick={() => handleReconcile(selected.id)}
                  className="rounded-xl text-xs"
                >
                  {reconcilingId === selected.id ? <Loader2 className="mr-1.5 size-3.5 animate-spin" /> : <ShieldCheck className="mr-1.5 size-3.5" />}
                  Verify with Razorpay
                </Button>
              )}
              {(selected.status === "captured" || selected.status === "partially_refunded") &&
                selected.provider_payment_id &&
                !selected.provider_payment_id.startsWith("pay_mock_") && (
                  <Button
                    variant="destructive"
                    size="sm"
                    disabled={refunding}
                    onClick={() => handleRefund(selected)}
                    className="rounded-xl text-xs"
                  >
                    {refunding ? <Loader2 className="mr-1.5 size-3.5 animate-spin" /> : <RotateCcw className="mr-1.5 size-3.5" />}
                    Initiate Refund
                  </Button>
                )}
              <Button variant="secondary" size="sm" onClick={() => setSelected(null)} className="rounded-xl text-xs">
                Close
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function RevenueReportsPanel({
  stats,
  analytics,
  payments,
}: {
  stats: AdminStats | null;
  analytics: AdminAnalyticsData | null;
  payments: AdminPaymentItem[];
}) {
  const [summary, setSummary] = useState<AdminBillingSummary | null>(null);

  useEffect(() => {
    fetch("/api/v1/admin/billing/summary", { credentials: "include" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => d && setSummary(d))
      .catch(() => null);
  }, []);

  const revData = (analytics?.daily_metrics ?? []).map((d) => ({
    date: d.date.slice(5),
    revenue: Number((d.revenue_minor / 100).toFixed(2)),
  }));

  const cur = summary?.currency || stats?.currency || "INR";

  return (
    <div className="flex flex-col gap-5">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="glass-surface rounded-[18px] p-5 flex flex-col gap-1">
          <span className="text-xs text-[#64748B] dark:text-[#94A3B8]">Gross Order Value (Captured)</span>
          <span className="text-2xl font-bold tabular-nums text-[#111827] dark:text-[#F8FAFC]">
            {formatPaise(summary?.gross_order_value_minor ?? 0, cur)}
          </span>
        </div>
        <div className="glass-surface rounded-[18px] p-5 flex flex-col gap-1">
          <span className="text-xs text-[#64748B] dark:text-[#94A3B8]">Discounts Applied</span>
          <span className="text-2xl font-bold tabular-nums text-cyan-600 dark:text-cyan-400">
            {formatPaise(summary?.total_discounts_minor ?? 0, cur)}
          </span>
        </div>
        <div className="glass-surface rounded-[18px] p-5 flex flex-col gap-1">
          <span className="text-xs text-[#64748B] dark:text-[#94A3B8]">Net Captured Revenue</span>
          <span className="text-2xl font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
            {formatPaise(summary?.net_revenue_minor ?? stats?.total_revenue_minor ?? 0, cur)}
          </span>
        </div>
        <div className="glass-surface rounded-[18px] p-5 flex flex-col gap-1">
          <span className="text-xs text-[#64748B] dark:text-[#94A3B8]">Recurring MRR (Auto-Renew Only)</span>
          <span className="text-2xl font-bold tabular-nums text-[#111827] dark:text-[#F8FAFC]">
            {formatPaise(summary?.mrr_minor ?? 0, cur)}
          </span>
        </div>
        <div className="glass-surface rounded-[18px] p-4 flex flex-col gap-1">
          <span className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">Refunds</span>
          <span className="text-xl font-bold tabular-nums text-red-600 dark:text-red-400">
            {formatPaise(summary?.total_refunds_minor ?? 0, cur)}
          </span>
        </div>
        <div className="glass-surface rounded-[18px] p-4 flex flex-col gap-1">
          <span className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">Complimentary Subscriptions</span>
          <span className="text-xl font-bold tabular-nums">
            {summary?.complimentary_subscriptions ?? 0}
          </span>
        </div>
        <div className="glass-surface rounded-[18px] p-4 flex flex-col gap-1">
          <span className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">Captured Payments</span>
          <span className="text-xl font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
            {summary?.successful_payments ?? payments.filter((p) => p.status === "captured").length}
          </span>
        </div>
        <div className="glass-surface rounded-[18px] p-4 flex flex-col gap-1">
          <span className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">Failed / Abandoned</span>
          <span className="text-xl font-bold tabular-nums">
            {(summary?.failed_payments ?? 0) + (summary?.pending_payments ?? 0)}
          </span>
        </div>
      </div>

      <div className="glass-surface rounded-[20px] p-5 flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold text-[#111827] dark:text-[#F8FAFC]">
              Revenue Trend (14 Days)
            </h2>
            <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
              Daily verified captured revenue in {cur} (unpaid orders excluded)
            </p>
          </div>
          <TrendingUp className="size-4 text-[#2563EB] dark:text-[#3B82F6]" />
        </div>
        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={revData} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
              <defs>
                <linearGradient id="revGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#2563EB" stopOpacity={0.35} />
                  <stop offset="95%" stopColor="#2563EB" stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" />
              <XAxis dataKey="date" tick={{ fontSize: 11, fill: "#64748B" }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fontSize: 11, fill: "#64748B" }} axisLine={false} tickLine={false} />
              <Tooltip
                contentStyle={{
                  borderRadius: "12px",
                  border: "1px solid rgba(148,163,184,0.25)",
                  backgroundColor: "rgba(15, 23, 42, 0.9)",
                  color: "#F8FAFC",
                  fontSize: "12px",
                }}
              />
              <Area type="monotone" dataKey="revenue" name={`Captured (${cur})`} stroke="#2563EB" fill="url(#revGrad)" strokeWidth={2} />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}
