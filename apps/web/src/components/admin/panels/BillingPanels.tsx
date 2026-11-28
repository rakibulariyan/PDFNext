"use client";

import React, { useMemo } from "react";
import { ColumnDef } from "@tanstack/react-table";
import { CheckCircle2, CreditCard, TrendingUp } from "lucide-react";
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
import { GlassDataTable } from "@/components/admin/panels/GlassDataTable";
import type {
  AdminAnalyticsData,
  AdminPaymentItem,
  AdminStats,
  AdminSubscriptionItem,
  PlanItem,
} from "@/components/admin/admin-types";

export function PlansPanel({
  plans,
  subscriptions,
}: {
  plans: PlanItem[];
  subscriptions: AdminSubscriptionItem[];
}) {
  return (
    <div className="flex flex-col gap-5">
      <div className="glass-surface rounded-[20px] p-5 flex flex-col gap-4">
        <div>
          <h2 className="text-base font-semibold text-[#111827] dark:text-[#F8FAFC]">
            Subscription Plans
          </h2>
          <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
            Active billing plans and entitlements configured in PostgreSQL
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {plans.map((plan) => (
            <div
              key={plan.id}
              className="rounded-2xl bg-white/70 dark:bg-[#111827]/70 border border-white/80 dark:border-white/10 p-5 flex flex-col gap-3"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <CreditCard className="size-4 text-[#2563EB] dark:text-[#3B82F6]" />
                  <h3 className="text-sm font-semibold text-[#111827] dark:text-[#F8FAFC]">
                    {plan.name}
                  </h3>
                </div>
                <Badge
                  variant="secondary"
                  className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-0 text-[10px]"
                >
                  {plan.is_active ? "Active" : "Inactive"}
                </Badge>
              </div>
              <div className="text-2xl font-bold tabular-nums text-[#111827] dark:text-[#F8FAFC]">
                {plan.amount_minor === 0
                  ? "Free"
                  : `₹${(plan.amount_minor / 100).toLocaleString("en-IN")} / ${plan.billing_interval}`}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {Object.entries(plan.entitlements || {}).map(([k, v]) => (
                  <span
                    key={k}
                    className="inline-flex items-center gap-1 rounded-lg bg-slate-100/80 dark:bg-white/5 px-2 py-1 text-[11px] text-[#64748B] dark:text-[#94A3B8]"
                  >
                    <CheckCircle2 className="size-3 text-[#2563EB]" />
                    {k}: {String(v)}
                  </span>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="glass-surface rounded-[20px] p-5 flex flex-col gap-4">
        <div>
          <h3 className="text-sm font-semibold text-[#111827] dark:text-[#F8FAFC]">
            Recent User Subscriptions
          </h3>
          <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
            Razorpay subscription records from PostgreSQL
          </p>
        </div>
        {subscriptions.length === 0 ? (
          <p className="text-xs text-[#64748B] dark:text-[#94A3B8] py-6 text-center">
            No user subscriptions created yet.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {subscriptions.map((sub) => (
              <div
                key={sub.id}
                className="rounded-xl bg-white/70 dark:bg-[#111827]/70 border border-white/80 dark:border-white/10 p-3.5 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[#111827] dark:text-[#F8FAFC] truncate">
                    {sub.user_email}
                  </p>
                  <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                    {sub.plan_name} • {sub.provider_subscription_id}
                  </p>
                </div>
                <Badge variant="secondary" className="text-[10px] capitalize">
                  {sub.status}
                </Badge>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export function PaymentsPanel({
  payments,
  externalFilter = "",
}: {
  payments: AdminPaymentItem[];
  externalFilter?: string;
}) {
  const columns = useMemo<ColumnDef<AdminPaymentItem>[]>(
    () => [
      {
        accessorKey: "user_email",
        header: "Customer",
        cell: ({ row }) => (
          <span className="font-medium text-[#111827] dark:text-[#F8FAFC]">
            {row.original.user_email}
          </span>
        ),
      },
      {
        accessorKey: "provider_payment_id",
        header: "Payment ID",
        cell: ({ row }) => (
          <span className="font-mono text-[11px] text-[#64748B] dark:text-[#94A3B8]">
            {row.original.provider_payment_id || "—"}
          </span>
        ),
      },
      {
        accessorKey: "amount_minor",
        header: "Amount",
        cell: ({ row }) => (
          <span className="font-semibold tabular-nums">
            ₹{(row.original.amount_minor / 100).toLocaleString("en-IN")}
          </span>
        ),
      },
      {
        accessorKey: "status",
        header: "Status",
        cell: ({ row }) => (
          <Badge
            variant="secondary"
            className={
              row.original.status === "captured"
                ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-0 text-[10px] capitalize"
                : "bg-red-500/15 text-red-600 dark:text-red-400 border-0 text-[10px] capitalize"
            }
          >
            {row.original.status}
          </Badge>
        ),
      },
      {
        accessorKey: "created_at",
        header: "Date",
        cell: ({ row }) => (
          <span className="text-[11px] text-[#64748B] dark:text-[#94A3B8] tabular-nums">
            {new Date(row.original.created_at).toLocaleString()}
          </span>
        ),
      },
    ],
    []
  );

  return (
    <div className="glass-surface rounded-[20px] p-5 flex flex-col gap-4">
      <div>
        <h2 className="text-base font-semibold text-[#111827] dark:text-[#F8FAFC]">
          Payments
        </h2>
        <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
          Verified Razorpay payment transactions stored in PostgreSQL
        </p>
      </div>
      <GlassDataTable
        columns={columns}
        data={payments}
        searchPlaceholder="Search payments by email or ID..."
        emptyMessage="No payment transactions recorded yet."
        externalFilter={externalFilter}
      />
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
  const revData = (analytics?.daily_metrics ?? []).map((d) => ({
    date: d.date.slice(5),
    revenue: Math.round(d.revenue_minor / 100),
  }));

  const capturedCount = payments.filter((p) => p.status === "captured").length;
  const failedCount = payments.filter((p) => p.status !== "captured").length;

  return (
    <div className="flex flex-col gap-5">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="glass-surface rounded-[18px] p-5 flex flex-col gap-1">
          <span className="text-xs text-[#64748B] dark:text-[#94A3B8]">Gross Captured Revenue</span>
          <span className="text-2xl font-bold tabular-nums text-[#111827] dark:text-[#F8FAFC]">
            ₹{((stats?.total_revenue_minor ?? 0) / 100).toLocaleString("en-IN")}
          </span>
        </div>
        <div className="glass-surface rounded-[18px] p-5 flex flex-col gap-1">
          <span className="text-xs text-[#64748B] dark:text-[#94A3B8]">Captured Transactions</span>
          <span className="text-2xl font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
            {capturedCount}
          </span>
        </div>
        <div className="glass-surface rounded-[18px] p-5 flex flex-col gap-1">
          <span className="text-xs text-[#64748B] dark:text-[#94A3B8]">Non-Captured / Failed</span>
          <span className="text-2xl font-bold tabular-nums text-[#111827] dark:text-[#F8FAFC]">
            {failedCount}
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
              Daily captured revenue in INR from PostgreSQL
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
              <Area type="monotone" dataKey="revenue" name="Revenue (₹)" stroke="#2563EB" fill="url(#revGrad)" strokeWidth={2} />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}
