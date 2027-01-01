"use client";

import React, { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import {
  CheckCircle2,
  Copy,
  Download,
  Eye,
  Gift,
  Loader2,
  LogOut,
  RefreshCw,
  Shield,
  ShieldAlert,
  UserCheck,
  Users,
  X,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatCurrency } from "@/lib/utils";
import type { AdminUserProfile } from "@/components/admin/admin-types";

interface UsersPanelProps {
  users: AdminUserProfile[];
  currentAdminId?: string;
  externalFilter?: string;
  onUpdateUser: (userId: string, payload: { role?: string; status?: string }) => Promise<void>;
}

interface CustomerSummary {
  total_customers: number;
  admin_count: number;
  free_customers: number;
  active_pro_customers: number;
  expired_pro_customers: number;
  complimentary_customers: number;
  verified_customers: number;
  unverified_customers: number;
  suspended_customers: number;
  new_today: number;
  new_this_month: number;
  active_30d: number;
  failed_logins_24h: number;
}

interface CustomerRow {
  id: string;
  name?: string | null;
  email: string;
  avatar_url?: string | null;
  auth_provider: string;
  email_verified: boolean;
  role: string;
  status: string;
  plan_name: string;
  subscription_status: string;
  subscription_source: string;
  subscription_expiry?: string | null;
  jobs_count: number;
  last_login_at?: string | null;
  created_at: string;
}

interface CustomerDetails {
  profile: {
    id: string;
    name?: string | null;
    email: string;
    avatar_url?: string | null;
    auth_provider: string;
    email_verified: boolean;
    role: string;
    status: string;
    totp_enabled: boolean;
    created_at: string;
    last_login_at?: string | null;
    lifetime_value_minor: number;
    verified_payments_count: number;
  };
  subscriptions: Array<{
    id: string;
    plan_name: string;
    plan_code: string;
    status: string;
    source_type: string;
    auto_renew: boolean;
    billing_interval?: string | null;
    original_amount_minor: number;
    discount_minor: number;
    paid_amount_minor?: number | null;
    coupon_code?: string | null;
    current_period_start?: string | null;
    current_period_end?: string | null;
    provider_subscription_id: string;
  }>;
  payments: Array<{
    id: string;
    provider_order_id?: string | null;
    provider_payment_id?: string | null;
    original_amount_minor: number;
    discount_minor: number;
    amount_minor: number;
    currency: string;
    coupon_code?: string | null;
    payment_method?: string | null;
    status: string;
    refund_amount_minor: number;
    created_at: string;
  }>;
  usage: {
    total_operations: number;
    successful_operations: number;
    failed_operations: number;
    top_tools: Array<{ name: string; count: number }>;
    recent_jobs: Array<{ id: string; tool_name: string; status: string; created_at?: string | null }>;
  };
  security: {
    active_sessions_count: number;
    sessions: Array<{ id: string; device_label: string; auth_scope: string; created_at: string; expires_at: string }>;
    recent_activity: Array<{ id: string; event_type: string; provider: string; failure_reason?: string | null; created_at: string }>;
  };
  coupon_redemptions_count: number;
  support_tickets: Array<{ id: string; subject: string; status: string; created_at?: string | null }>;
}

type DetailTab = "overview" | "billing" | "usage" | "security" | "support";

function getInitials(name?: string | null, email?: string) {
  const src = (name || email || "U").trim();
  const parts = src.split(/\s+/);
  return (parts.length >= 2 ? parts[0][0] + parts[1][0] : src.slice(0, 2)).toUpperCase();
}

function subBadgeClass(status: string) {
  if (status === "active" || status === "complimentary")
    return "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/20";
  if (status === "expired" || status === "cancelled" || status === "revoked")
    return "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/20";
  return "bg-slate-500/10 text-[#64748B] dark:text-[#94A3B8] border-slate-300/40 dark:border-white/10";
}

export function UsersPanel({
  users,
  currentAdminId,
  externalFilter = "",
  onUpdateUser,
}: UsersPanelProps) {
  const [summary, setSummary] = useState<CustomerSummary | null>(null);
  const [customers, setCustomers] = useState<CustomerRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);

  // Filters
  const [search, setSearch] = useState(externalFilter);
  const [planFilter, setPlanFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [verifiedFilter, setVerifiedFilter] = useState("all");
  const [providerFilter, setProviderFilter] = useState("all");

  // Customer 360 Modal
  const [details, setDetails] = useState<CustomerDetails | null>(null);
  const [detailsLoading, setDetailsLoading] = useState(false);
  const [detailTab, setDetailTab] = useState<DetailTab>("overview");
  const [grantDays, setGrantDays] = useState(30);
  const [granting, setGranting] = useState(false);

  useEffect(() => {
    if (externalFilter !== undefined) setSearch(externalFilter);
  }, [externalFilter]);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        q: search.trim(),
        plan_filter: planFilter,
        status_filter: statusFilter,
        verified_filter: verifiedFilter,
        provider_filter: providerFilter,
        limit: "200",
      });
      const [sRes, cRes] = await Promise.all([
        fetch("/api/v1/admin/customers/summary", { credentials: "include" }),
        fetch(`/api/v1/admin/customers?${params.toString()}`, { credentials: "include" }),
      ]);
      if (sRes.ok) setSummary(await sRes.json());
      if (cRes.ok) setCustomers(await cRes.json());
    } finally {
      setLoading(false);
    }
  }, [search, planFilter, statusFilter, verifiedFilter, providerFilter]);

  useEffect(() => {
    const t = setTimeout(loadData, 200);
    return () => clearTimeout(t);
  }, [loadData, users.length]);

  const openDetails = async (userId: string) => {
    setDetailsLoading(true);
    setDetailTab("overview");
    try {
      const res = await fetch(`/api/v1/admin/customers/${userId}/details`, { credentials: "include" });
      if (!res.ok) throw new Error("Failed to load customer details.");
      setDetails(await res.json());
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Could not load customer.");
    } finally {
      setDetailsLoading(false);
    }
  };

  const handleToggleSuspend = async (userId: string, currentStatus: string) => {
    const nextStatus = currentStatus === "active" ? "suspended" : "active";
    if (!window.confirm(`${nextStatus === "suspended" ? "Suspend" : "Restore"} this customer account?`)) return;
    setBusyId(userId);
    try {
      await onUpdateUser(userId, { status: nextStatus });
      toast.success(`Account ${nextStatus}.`);
      await loadData();
      if (details?.profile.id === userId) await openDetails(userId);
    } finally {
      setBusyId(null);
    }
  };

  const handleRevokeSessions = async (userId: string) => {
    if (!window.confirm("Revoke all active sessions for this customer?")) return;
    setBusyId(userId);
    try {
      const res = await fetch(`/api/v1/admin/users/${userId}/revoke-sessions`, {
        method: "POST",
        credentials: "include",
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.detail?.error?.message || "Failed to revoke sessions.");
      toast.success(data.message || "Sessions revoked.");
      if (details?.profile.id === userId) await openDetails(userId);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Could not revoke sessions.");
    } finally {
      setBusyId(null);
    }
  };

  const handleGrantComp = async (userId: string) => {
    if (!window.confirm(`Grant complimentary PDFNext Pro for ${grantDays} days?`)) return;
    setGranting(true);
    try {
      const res = await fetch("/api/v1/admin/subscriptions/grant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ user_id: userId, plan_code: "pro_monthly", duration_days: grantDays }),
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        throw new Error(d.detail?.error?.message || "Failed to grant complimentary access.");
      }
      toast.success(`Granted ${grantDays} days complimentary Pro.`);
      await loadData();
      if (details?.profile.id === userId) await openDetails(userId);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Grant failed.");
    } finally {
      setGranting(false);
    }
  };

  const handleExportCsv = () => {
    const headers = ["Name", "Email", "Provider", "Verified", "Plan", "Sub Status", "Expiry", "Account Status", "PDF Ops", "Joined", "Last Login"];
    const rows = customers.map((c) => [
      c.name || "",
      c.email,
      c.auth_provider,
      c.email_verified ? "yes" : "no",
      c.plan_name,
      c.subscription_status,
      c.subscription_expiry || "",
      c.status,
      c.jobs_count,
      c.created_at,
      c.last_login_at || "",
    ]);
    const csv = [headers, ...rows].map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `pdfnext-customers-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const clearFilters = () => {
    setSearch("");
    setPlanFilter("all");
    setStatusFilter("all");
    setVerifiedFilter("all");
    setProviderFilter("all");
  };

  return (
    <div className="flex flex-col gap-5">
      {/* Customer Summary Cards (admins strictly separated) */}
      {summary && (
        <div className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-6 gap-2.5 text-xs">
          <div className="glass-surface rounded-2xl p-3.5">
            <span className="text-[10px] uppercase text-[#64748B] dark:text-[#94A3B8]">Customers</span>
            <p className="text-xl font-bold tabular-nums">{summary.total_customers}</p>
            <span className="text-[10px] text-[#64748B]">+{summary.admin_count} admins sep.</span>
          </div>
          <div className="glass-surface rounded-2xl p-3.5">
            <span className="text-[10px] uppercase text-[#64748B] dark:text-[#94A3B8]">Active Pro</span>
            <p className="text-xl font-bold tabular-nums text-emerald-600 dark:text-emerald-400">{summary.active_pro_customers}</p>
            <span className="text-[10px] text-[#64748B]">{summary.complimentary_customers} comp.</span>
          </div>
          <div className="glass-surface rounded-2xl p-3.5">
            <span className="text-[10px] uppercase text-[#64748B] dark:text-[#94A3B8]">Free / Expired</span>
            <p className="text-xl font-bold tabular-nums">{summary.free_customers}</p>
            <span className="text-[10px] text-amber-600 dark:text-amber-400">{summary.expired_pro_customers} expired Pro</span>
          </div>
          <div className="glass-surface rounded-2xl p-3.5">
            <span className="text-[10px] uppercase text-[#64748B] dark:text-[#94A3B8]">Verified</span>
            <p className="text-xl font-bold tabular-nums text-emerald-600 dark:text-emerald-400">{summary.verified_customers}</p>
            <span className="text-[10px] text-amber-600 dark:text-amber-400">{summary.unverified_customers} unverified</span>
          </div>
          <div className="glass-surface rounded-2xl p-3.5">
            <span className="text-[10px] uppercase text-[#64748B] dark:text-[#94A3B8]">New (Today / Mo)</span>
            <p className="text-xl font-bold tabular-nums">{summary.new_today} / {summary.new_this_month}</p>
            <span className="text-[10px] text-[#64748B]">{summary.active_30d} active 30d</span>
          </div>
          <div className="glass-surface rounded-2xl p-3.5">
            <span className="text-[10px] uppercase text-[#64748B] dark:text-[#94A3B8]">Security</span>
            <p className="text-xl font-bold tabular-nums text-red-600 dark:text-red-400">{summary.suspended_customers}</p>
            <span className="text-[10px] text-rose-500">{summary.failed_logins_24h} failed (24h)</span>
          </div>
        </div>
      )}

      {/* Main Customer Table */}
      <div className="glass-surface rounded-[20px] p-5 flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-[#111827] dark:text-[#F8FAFC]">
              Customer Management
            </h2>
            <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
              Search customers, inspect 360° profiles, manage subscriptions, and enforce account security
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={loadData} className="h-8 text-xs rounded-lg">
              <RefreshCw className="size-3.5 mr-1" /> Refresh
            </Button>
            <Button variant="outline" size="sm" onClick={handleExportCsv} className="h-8 text-xs rounded-lg">
              <Download className="size-3.5 mr-1" /> CSV
            </Button>
          </div>
        </div>

        {/* Combined Filters */}
        <div className="flex flex-wrap items-center gap-2">
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name, email, or UUID..."
            className="h-8 w-56 rounded-lg text-xs"
          />
          <select value={planFilter} onChange={(e) => setPlanFilter(e.target.value)} className="h-8 rounded-lg border border-slate-200 dark:border-white/10 bg-white/80 dark:bg-[#0B1220] px-2 text-xs">
            <option value="all">All plans</option>
            <option value="free">Free</option>
            <option value="pro_active">Active Pro</option>
            <option value="complimentary">Complimentary</option>
            <option value="expired">Expired Pro</option>
          </select>
          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="h-8 rounded-lg border border-slate-200 dark:border-white/10 bg-white/80 dark:bg-[#0B1220] px-2 text-xs">
            <option value="all">All accounts</option>
            <option value="active">Active</option>
            <option value="suspended">Suspended</option>
          </select>
          <select value={verifiedFilter} onChange={(e) => setVerifiedFilter(e.target.value)} className="h-8 rounded-lg border border-slate-200 dark:border-white/10 bg-white/80 dark:bg-[#0B1220] px-2 text-xs">
            <option value="all">All emails</option>
            <option value="verified">Verified</option>
            <option value="unverified">Unverified</option>
          </select>
          <select value={providerFilter} onChange={(e) => setProviderFilter(e.target.value)} className="h-8 rounded-lg border border-slate-200 dark:border-white/10 bg-white/80 dark:bg-[#0B1220] px-2 text-xs">
            <option value="all">All providers</option>
            <option value="email">Email</option>
            <option value="google">Google</option>
          </select>
          <Button variant="ghost" size="sm" onClick={clearFilters} className="h-8 text-xs">
            Clear All
          </Button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-slate-200/70 dark:border-white/10 text-left text-[11px] uppercase tracking-wider text-[#64748B] dark:text-[#94A3B8]">
                <th className="py-2.5 pr-3">Customer</th>
                <th className="py-2.5 pr-3">Provider</th>
                <th className="py-2.5 pr-3">Plan / Sub</th>
                <th className="py-2.5 pr-3">Expiry</th>
                <th className="py-2.5 pr-3">Ops</th>
                <th className="py-2.5 pr-3">Status</th>
                <th className="py-2.5 pr-3">Joined</th>
                <th className="py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/50 dark:divide-white/[0.06]">
              {loading ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center">
                    <Loader2 className="size-5 animate-spin mx-auto text-primary" />
                  </td>
                </tr>
              ) : customers.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-[#64748B]">
                    No customers match your filters.
                  </td>
                </tr>
              ) : (
                customers.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50/50 dark:hover:bg-white/[0.03]">
                    <td className="py-2.5 pr-3">
                      <div className="flex items-center gap-2.5">
                        <div className="size-8 rounded-full bg-blue-500/15 text-[#2563EB] dark:text-[#38BDF8] flex items-center justify-center text-[11px] font-bold shrink-0">
                          {getInitials(c.name, c.email)}
                        </div>
                        <div className="min-w-0">
                          <div className="font-medium text-[#111827] dark:text-[#F8FAFC] truncate flex items-center gap-1">
                            <span>{c.name || "Unnamed"}</span>
                            {c.email_verified && <CheckCircle2 className="size-3 text-emerald-500 shrink-0" />}
                          </div>
                          <div className="text-[11px] text-[#64748B] dark:text-[#94A3B8] truncate">{c.email}</div>
                        </div>
                      </div>
                    </td>
                    <td className="py-2.5 pr-3 capitalize text-[11px]">{c.auth_provider}</td>
                    <td className="py-2.5 pr-3">
                      <div className="flex flex-col gap-0.5">
                        <span className="font-medium">{c.plan_name}</span>
                        <Badge variant="outline" className={`w-fit text-[9px] capitalize ${subBadgeClass(c.subscription_status)}`}>
                          {c.subscription_status}
                        </Badge>
                      </div>
                    </td>
                    <td className="py-2.5 pr-3 text-[11px] tabular-nums text-[#64748B] dark:text-[#94A3B8]">
                      {c.subscription_expiry ? new Date(c.subscription_expiry).toLocaleDateString() : "—"}
                    </td>
                    <td className="py-2.5 pr-3 tabular-nums">{c.jobs_count}</td>
                    <td className="py-2.5 pr-3">
                      <Badge
                        variant="outline"
                        className={
                          c.status === "active"
                            ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/20 text-[10px] capitalize"
                            : "bg-red-500/15 text-red-600 dark:text-red-400 border-red-500/20 text-[10px] capitalize"
                        }
                      >
                        {c.status}
                      </Badge>
                    </td>
                    <td className="py-2.5 pr-3 text-[11px] tabular-nums text-[#64748B] dark:text-[#94A3B8]">
                      {new Date(c.created_at).toLocaleDateString()}
                    </td>
                    <td className="py-2.5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <Button variant="outline" size="sm" onClick={() => openDetails(c.id)} className="h-7 px-2 text-[10px] rounded-lg">
                          <Eye className="size-3 mr-1" /> Details
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={busyId === c.id || currentAdminId === c.id}
                          onClick={() => handleToggleSuspend(c.id, c.status)}
                          className="h-7 px-2 text-[10px] rounded-lg"
                        >
                          {c.status === "active" ? "Suspend" : "Restore"}
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Customer 360 Details Modal */}
      {(details || detailsLoading) && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-4">
          <div className="w-full max-w-4xl max-h-[90vh] overflow-y-auto rounded-2xl border border-white/15 bg-[#0B1220] text-[#F8FAFC] p-6 shadow-2xl space-y-5">
            {detailsLoading && !details ? (
              <div className="py-12 flex justify-center">
                <Loader2 className="size-7 animate-spin text-primary" />
              </div>
            ) : details ? (
              <>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="size-11 rounded-full bg-blue-500/20 text-cyan-300 flex items-center justify-center font-bold">
                      {getInitials(details.profile.name, details.profile.email)}
                    </div>
                    <div>
                      <h3 className="text-base font-semibold flex items-center gap-2">
                        <span>{details.profile.name || "Unnamed Customer"}</span>
                        <Badge variant="outline" className="text-[10px] capitalize border-white/15">
                          {details.profile.status}
                        </Badge>
                      </h3>
                      <p className="text-xs text-slate-400">{details.profile.email}</p>
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard?.writeText(details.profile.id);
                          toast.success("Customer UUID copied.");
                        }}
                        className="mt-0.5 inline-flex items-center gap-1 font-mono text-[10px] text-slate-500 hover:text-cyan-300"
                      >
                        <Copy className="size-2.5" /> {details.profile.id}
                      </button>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button variant="outline" size="sm" onClick={() => handleRevokeSessions(details.profile.id)} className="h-8 text-xs">
                      <LogOut className="size-3.5 mr-1" /> Revoke Sessions
                    </Button>
                    <Button variant="secondary" size="sm" onClick={() => setDetails(null)} className="h-8 text-xs">
                      <X className="size-3.5" />
                    </Button>
                  </div>
                </div>

                {/* Tabs */}
                <div className="flex flex-wrap gap-1.5 border-b border-white/10 pb-2">
                  {(["overview", "billing", "usage", "security", "support"] as DetailTab[]).map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setDetailTab(t)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium capitalize transition-colors ${
                        detailTab === t ? "bg-[#2563EB] text-white" : "text-slate-400 hover:bg-white/5 hover:text-white"
                      }`}
                    >
                      {t === "billing" ? "Subscription & Billing" : t === "usage" ? "PDF Usage" : t}
                    </button>
                  ))}
                </div>

                {detailTab === "overview" && (
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
                    <div className="rounded-xl bg-white/[0.04] p-3">
                      <p className="text-[10px] uppercase text-slate-400">Lifetime Value</p>
                      <p className="text-lg font-bold tabular-nums text-emerald-400">
                        {formatCurrency(details.profile.lifetime_value_minor, "INR")}
                      </p>
                    </div>
                    <div className="rounded-xl bg-white/[0.04] p-3">
                      <p className="text-[10px] uppercase text-slate-400">PDF Operations</p>
                      <p className="text-lg font-bold tabular-nums">{details.usage.total_operations}</p>
                    </div>
                    <div className="rounded-xl bg-white/[0.04] p-3">
                      <p className="text-[10px] uppercase text-slate-400">Verified Payments</p>
                      <p className="text-lg font-bold tabular-nums">{details.profile.verified_payments_count}</p>
                    </div>
                    <div className="rounded-xl bg-white/[0.04] p-3">
                      <p className="text-[10px] uppercase text-slate-400">Provider / Email</p>
                      <p className="font-medium capitalize mt-0.5">
                        {details.profile.auth_provider} • {details.profile.email_verified ? "Verified" : "Unverified"}
                      </p>
                    </div>
                    <div className="rounded-xl bg-white/[0.04] p-3">
                      <p className="text-[10px] uppercase text-slate-400">Joined</p>
                      <p className="mt-0.5">{new Date(details.profile.created_at).toLocaleString()}</p>
                    </div>
                    <div className="rounded-xl bg-white/[0.04] p-3">
                      <p className="text-[10px] uppercase text-slate-400">Last Login</p>
                      <p className="mt-0.5">
                        {details.profile.last_login_at ? new Date(details.profile.last_login_at).toLocaleString() : "—"}
                      </p>
                    </div>

                    {/* Grant Complimentary Pro inline control */}
                    <div className="col-span-full rounded-xl border border-cyan-500/25 bg-cyan-500/10 p-3.5 flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-2">
                        <Gift className="size-4 text-cyan-300" />
                        <span className="font-medium">Grant Complimentary PDFNext Pro</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <select
                          value={grantDays}
                          onChange={(e) => setGrantDays(Number(e.target.value))}
                          className="h-8 rounded-lg border border-white/15 bg-[#0F172A] px-2 text-xs"
                        >
                          {[7, 15, 30, 90, 180, 365].map((d) => (
                            <option key={d} value={d}>{d} days</option>
                          ))}
                        </select>
                        <Button size="sm" disabled={granting} onClick={() => handleGrantComp(details.profile.id)} className="h-8 text-xs">
                          {granting && <Loader2 className="mr-1.5 size-3 animate-spin" />}
                          Grant Pro
                        </Button>
                      </div>
                    </div>
                  </div>
                )}

                {detailTab === "billing" && (
                  <div className="space-y-4 text-xs">
                    <div>
                      <h4 className="font-semibold mb-2">Subscriptions ({details.subscriptions.length})</h4>
                      {details.subscriptions.length === 0 ? (
                        <p className="text-slate-400">No subscription history.</p>
                      ) : (
                        <div className="space-y-2">
                          {details.subscriptions.map((s) => (
                            <div key={s.id} className="rounded-xl bg-white/[0.04] p-3 flex flex-wrap items-center justify-between gap-2">
                              <div>
                                <div className="font-medium">{s.plan_name} • <span className="capitalize">{s.status}</span></div>
                                <div className="text-[11px] text-slate-400 font-mono">{s.provider_subscription_id}</div>
                              </div>
                              <div className="text-right tabular-nums">
                                <div>Paid: {s.paid_amount_minor != null ? formatCurrency(s.paid_amount_minor, "INR") : "—"} {s.coupon_code ? `(${s.coupon_code})` : ""}</div>
                                <div className="text-[10px] text-slate-400">
                                  Expires: {s.current_period_end ? new Date(s.current_period_end).toLocaleDateString() : "—"}
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                    <div>
                      <h4 className="font-semibold mb-2">Payments ({details.payments.length})</h4>
                      {details.payments.length === 0 ? (
                        <p className="text-slate-400">No payment records.</p>
                      ) : (
                        <div className="overflow-x-auto">
                          <table className="w-full text-[11px]">
                            <thead className="border-b border-white/10 text-left text-slate-400">
                              <tr>
                                <th className="py-1.5 pr-2">Payment ID</th>
                                <th className="py-1.5 px-2">Original</th>
                                <th className="py-1.5 px-2">Coupon</th>
                                <th className="py-1.5 px-2">Paid</th>
                                <th className="py-1.5 px-2">Status</th>
                                <th className="py-1.5 pl-2">Date</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-white/5 tabular-nums">
                              {details.payments.map((p) => (
                                <tr key={p.id}>
                                  <td className="py-1.5 pr-2 font-mono">{p.provider_payment_id || p.provider_order_id || "—"}</td>
                                  <td className="py-1.5 px-2">{formatCurrency(p.original_amount_minor, p.currency)}</td>
                                  <td className="py-1.5 px-2 font-mono text-cyan-300">{p.coupon_code || "—"}</td>
                                  <td className="py-1.5 px-2 font-semibold">{formatCurrency(p.amount_minor, p.currency)}</td>
                                  <td className="py-1.5 px-2 capitalize">{p.status}</td>
                                  <td className="py-1.5 pl-2 text-slate-400">{new Date(p.created_at).toLocaleDateString()}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {detailTab === "usage" && (
                  <div className="space-y-4 text-xs">
                    <div className="grid grid-cols-3 gap-3">
                      <div className="rounded-xl bg-white/[0.04] p-3">
                        <p className="text-[10px] uppercase text-slate-400">Total Ops</p>
                        <p className="text-lg font-bold tabular-nums">{details.usage.total_operations}</p>
                      </div>
                      <div className="rounded-xl bg-white/[0.04] p-3">
                        <p className="text-[10px] uppercase text-slate-400">Completed</p>
                        <p className="text-lg font-bold tabular-nums text-emerald-400">{details.usage.successful_operations}</p>
                      </div>
                      <div className="rounded-xl bg-white/[0.04] p-3">
                        <p className="text-[10px] uppercase text-slate-400">Failed</p>
                        <p className="text-lg font-bold tabular-nums text-red-400">{details.usage.failed_operations}</p>
                      </div>
                    </div>
                    {details.usage.top_tools.length > 0 && (
                      <div>
                        <h4 className="font-semibold mb-2">Most Used Tools</h4>
                        <div className="flex flex-wrap gap-2">
                          {details.usage.top_tools.map((t) => (
                            <Badge key={t.name} variant="outline" className="text-[11px] border-white/15">
                              {t.name}: {t.count}
                            </Badge>
                          ))}
                        </div>
                      </div>
                    )}
                    <p className="text-[11px] text-slate-400">
                      Privacy note: only operational metadata is shown — private customer PDF contents are never exposed.
                    </p>
                  </div>
                )}

                {detailTab === "security" && (
                  <div className="space-y-4 text-xs">
                    <div>
                      <h4 className="font-semibold mb-2">Active Sessions ({details.security.active_sessions_count})</h4>
                      {details.security.sessions.length === 0 ? (
                        <p className="text-slate-400">No active sessions.</p>
                      ) : (
                        <div className="space-y-1.5">
                          {details.security.sessions.map((s) => (
                            <div key={s.id} className="rounded-lg bg-white/[0.04] px-3 py-2 flex justify-between">
                              <span>{s.device_label} ({s.auth_scope})</span>
                              <span className="text-slate-400 tabular-nums">Expires {new Date(s.expires_at).toLocaleDateString()}</span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                    <div>
                      <h4 className="font-semibold mb-2">Recent Auth Activity</h4>
                      <div className="space-y-1.5">
                        {details.security.recent_activity.slice(0, 10).map((ev) => (
                          <div key={ev.id} className="rounded-lg bg-white/[0.04] px-3 py-1.5 flex justify-between text-[11px]">
                            <span>{ev.event_type} ({ev.provider}){ev.failure_reason ? ` — ${ev.failure_reason}` : ""}</span>
                            <span className="text-slate-400 tabular-nums">{new Date(ev.created_at).toLocaleString()}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                )}

                {detailTab === "support" && (
                  <div className="space-y-2 text-xs">
                    {details.support_tickets.length === 0 ? (
                      <p className="text-slate-400">No support requests found for this email.</p>
                    ) : (
                      details.support_tickets.map((t) => (
                        <div key={t.id} className="rounded-lg bg-white/[0.04] p-3 flex justify-between">
                          <span className="font-medium">{t.subject}</span>
                          <Badge variant="outline" className="text-[10px] capitalize">{t.status}</Badge>
                        </div>
                      ))
                    )}
                  </div>
                )}
              </>
            ) : null}
          </div>
        </div>
      )}
    </div>
  );
}

export function RolesPermissionsPanel({ users }: { users: AdminUserProfile[] }) {
  const adminCount = users.filter((u) => u.role === "admin").length;
  const userCount = users.filter((u) => u.role !== "admin").length;

  const roles = [
    {
      name: "Administrator (`admin`)",
      count: adminCount,
      icon: Shield,
      description:
        "Full access to `/admin` console, tool limits, job cancellation, user suspension, billing inspection, support management, legal editing, and audit logs.",
      permissions: [
        "Enforced server-side via `require_admin` dependency",
        "Mandatory TOTP 2FA support",
        "Final active administrator protected from demotion/suspension",
        "All mutations recorded in `admin_audit_logs`",
      ],
    },
    {
      name: "Standard User (`user`)",
      count: userCount,
      icon: Users,
      description:
        "Access to public PDF tools, personal account dashboard (`/account`), subscription billing, and own server job history.",
      permissions: [
        "Single-owner job isolation (`user_id` check)",
        "Blocked from `/api/v1/admin/*` with HTTP 403",
        "Cannot view other users' files or audit logs",
      ],
    },
  ];

  return (
    <div className="flex flex-col gap-5">
      <div className="glass-surface rounded-[20px] p-5 flex flex-col gap-2">
        <div className="flex items-center gap-2">
          <UserCheck className="size-4 text-[#2563EB] dark:text-[#3B82F6]" />
          <h2 className="text-base font-semibold text-[#111827] dark:text-[#F8FAFC]">
            Roles &amp; Permissions (RBAC)
          </h2>
        </div>
        <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
          PDFNext enforces role-based access control at the FastAPI dependency layer (`require_admin`). Roles are stored on the `users` table in PostgreSQL.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {roles.map((r) => {
          const Icon = r.icon;
          return (
            <div key={r.name} className="glass-surface rounded-[20px] p-5 flex flex-col gap-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="size-9 rounded-xl bg-[#2563EB]/12 text-[#2563EB] dark:text-[#3B82F6] flex items-center justify-center">
                    <Icon className="size-4" />
                  </div>
                  <h3 className="text-sm font-semibold text-[#111827] dark:text-[#F8FAFC]">
                    {r.name}
                  </h3>
                </div>
                <Badge variant="secondary" className="tabular-nums text-xs">
                  {r.count} accounts
                </Badge>
              </div>
              <p className="text-xs text-[#64748B] dark:text-[#94A3B8] leading-relaxed">
                {r.description}
              </p>
              <ul className="flex flex-col gap-2">
                {r.permissions.map((p) => (
                  <li key={p} className="flex items-center gap-2 text-xs text-[#111827] dark:text-[#F8FAFC]">
                    <CheckCircle2 className="size-3.5 text-emerald-500 shrink-0" />
                    <span>{p}</span>
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </div>

      <div className="glass-surface rounded-[18px] p-4 flex items-center gap-3 text-xs text-[#64748B] dark:text-[#94A3B8]">
        <ShieldAlert className="size-4 text-amber-500 shrink-0" />
        <span>
          Custom role creation is not enabled in this release. Final administrator protection prevents accidental demotion or suspension of the last active admin.
        </span>
      </div>
    </div>
  );
}
