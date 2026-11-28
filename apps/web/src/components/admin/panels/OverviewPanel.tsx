"use client";

import React from "react";
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  CreditCard,
  Database,
  DollarSign,
  HardDrive,
  Layers,
  Users,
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
import type {
  AdminAnalyticsData,
  AdminModuleId,
  AdminStats,
  AdminSystemHealth,
  JobItem,
} from "@/components/admin/admin-types";

interface OverviewPanelProps {
  stats: AdminStats | null;
  analytics: AdminAnalyticsData | null;
  jobs: JobItem[];
  systemHealth: AdminSystemHealth | null;
  onNavigate: (id: AdminModuleId) => void;
}

export function OverviewPanel({
  stats,
  analytics,
  jobs,
  systemHealth,
  onNavigate,
}: OverviewPanelProps) {
  const kpiCards = [
    {
      label: "Registered Users",
      value: stats?.total_users ?? 0,
      sub: "Total accounts in PostgreSQL",
      icon: Users,
      accent: "text-[#2563EB] bg-[#2563EB]/12 dark:text-[#3B82F6] dark:bg-[#3B82F6]/15",
      target: "users" as AdminModuleId,
    },
    {
      label: "Active Subscriptions",
      value: stats?.active_subscriptions ?? 0,
      sub: "Verified Pro plans",
      icon: CreditCard,
      accent: "text-indigo-600 bg-indigo-500/12 dark:text-indigo-400 dark:bg-indigo-500/15",
      target: "plans" as AdminModuleId,
    },
    {
      label: "Total Jobs Processed",
      value: stats?.total_jobs ?? 0,
      sub: `${stats?.completed_jobs ?? 0} completed • ${stats?.failed_jobs ?? 0} failed`,
      icon: Layers,
      accent: "text-sky-600 bg-sky-500/12 dark:text-sky-400 dark:bg-sky-500/15",
      target: "jobs" as AdminModuleId,
    },
    {
      label: "Total Revenue",
      value: `₹${((stats?.total_revenue_minor ?? 0) / 100).toLocaleString("en-IN")}`,
      sub: "Captured Razorpay payments",
      icon: DollarSign,
      accent: "text-emerald-600 bg-emerald-500/12 dark:text-emerald-400 dark:bg-emerald-500/15",
      target: "revenue" as AdminModuleId,
    },
  ];

  const chartData = (analytics?.daily_metrics ?? []).map((d) => ({
    date: d.date.slice(5),
    jobs: d.total_jobs,
    completed: d.completed_jobs,
    failed: d.failed_jobs,
    revenue: Math.round(d.revenue_minor / 100),
  }));

  return (
    <div className="flex flex-col gap-5">
      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {kpiCards.map((kpi) => {
          const Icon = kpi.icon;
          return (
            <button
              key={kpi.label}
              type="button"
              onClick={() => onNavigate(kpi.target)}
              className="text-left glass-surface glass-interactive rounded-[18px] p-5 flex flex-col gap-3"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-[#64748B] dark:text-[#94A3B8]">
                  {kpi.label}
                </span>
                <div className={`size-9 rounded-xl flex items-center justify-center ${kpi.accent}`}>
                  <Icon className="size-4" />
                </div>
              </div>
              <div className="text-2xl font-bold tracking-tight tabular-nums text-[#111827] dark:text-[#F8FAFC]">
                {kpi.value}
              </div>
              <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8] tabular-nums">
                {kpi.sub}
              </p>
            </button>
          );
        })}
      </div>

      {/* Charts & System Health */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <div className="xl:col-span-8 glass-surface rounded-[20px] p-5 flex flex-col gap-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-[#111827] dark:text-[#F8FAFC]">
                Processing Activity (14 Days)
              </h2>
              <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                Daily server PDF jobs recorded in PostgreSQL
              </p>
            </div>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => onNavigate("analytics")}
              className="text-xs text-[#2563EB] dark:text-[#3B82F6] rounded-xl"
            >
              Full analytics
            </Button>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartData} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                <defs>
                  <linearGradient id="jobsBlueGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#2563EB" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#2563EB" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" />
                <XAxis dataKey="date" tick={{ fontSize: 11, fill: "#64748B" }} axisLine={false} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: "#64748B" }} axisLine={false} tickLine={false} />
                <Tooltip
                  contentStyle={{
                    borderRadius: "12px",
                    border: "1px solid rgba(148,163,184,0.25)",
                    backgroundColor: "rgba(15, 23, 42, 0.9)",
                    color: "#F8FAFC",
                    fontSize: "12px",
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="jobs"
                  name="Total Jobs"
                  stroke="#2563EB"
                  strokeWidth={2}
                  fill="url(#jobsBlueGrad)"
                />
                <Area
                  type="monotone"
                  dataKey="completed"
                  name="Completed"
                  stroke="#10B981"
                  strokeWidth={1.75}
                  fill="transparent"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* System Health Card */}
        <div className="xl:col-span-4 glass-surface rounded-[20px] p-5 flex flex-col justify-between gap-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-[#111827] dark:text-[#F8FAFC]">
                System Health
              </h2>
              <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                Live infrastructure telemetry
              </p>
            </div>
            <Activity className="size-4 text-[#2563EB] dark:text-[#3B82F6]" />
          </div>

          <div className="flex flex-col gap-2.5">
            {[
              {
                label: "FastAPI Service",
                status: systemHealth?.api_status ?? "checking",
                icon: Activity,
              },
              {
                label: "PostgreSQL Database",
                status: systemHealth?.database_status ?? "checking",
                icon: Database,
              },
              {
                label: "Redis Job Queue",
                status: systemHealth?.redis_status ?? "checking",
                icon: Layers,
              },
              {
                label: "Temporary Storage",
                status: systemHealth?.storage_status ?? "checking",
                icon: HardDrive,
              },
            ].map((item) => {
              const Icon = item.icon;
              const isOk = item.status === "healthy";
              return (
                <div
                  key={item.label}
                  className="flex items-center justify-between rounded-xl bg-white/60 dark:bg-white/[0.04] border border-white/70 dark:border-white/10 px-3 py-2.5"
                >
                  <div className="flex items-center gap-2.5">
                    <Icon className="size-4 text-[#64748B] dark:text-[#94A3B8]" />
                    <span className="text-xs font-medium text-[#111827] dark:text-[#F8FAFC]">
                      {item.label}
                    </span>
                  </div>
                  <Badge
                    variant="secondary"
                    className={
                      isOk
                        ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-0 text-[10px] capitalize"
                        : "bg-amber-500/15 text-amber-700 dark:text-amber-400 border-0 text-[10px] capitalize"
                    }
                  >
                    {isOk ? (
                      <CheckCircle2 className="size-3 mr-1" />
                    ) : (
                      <AlertTriangle className="size-3 mr-1" />
                    )}
                    {item.status}
                  </Badge>
                </div>
              );
            })}
          </div>

          <Button
            variant="outline"
            size="sm"
            onClick={() => onNavigate("system-health")}
            className="w-full rounded-xl h-9 text-xs bg-white/60 dark:bg-white/5"
          >
            Inspect diagnostics
          </Button>
        </div>
      </div>

      {/* Recent Processing Jobs */}
      <div className="glass-surface rounded-[20px] p-5 flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold text-[#111827] dark:text-[#F8FAFC]">
              Recent PDF Processing Jobs
            </h2>
            <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
              Latest 6 server jobs across guest and registered sessions
            </p>
          </div>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => onNavigate("jobs")}
            className="text-xs text-[#2563EB] dark:text-[#3B82F6] rounded-xl"
          >
            View all jobs
          </Button>
        </div>

        {jobs.length === 0 ? (
          <p className="text-xs text-[#64748B] dark:text-[#94A3B8] py-6 text-center">
            No server processing jobs recorded yet.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {jobs.slice(0, 6).map((job) => (
              <div
                key={job.id}
                className="rounded-xl bg-white/70 dark:bg-[#111827]/70 border border-white/80 dark:border-white/10 p-3.5 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[#111827] dark:text-[#F8FAFC] truncate">
                    {job.tool_slug}
                  </p>
                  <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8] tabular-nums mt-0.5">
                    {(job.input_bytes / 1024).toFixed(1)} KB • {new Date(job.created_at).toLocaleDateString()}
                  </p>
                </div>
                <Badge
                  variant="secondary"
                  className={
                    job.status === "completed"
                      ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-0 text-[10px] capitalize"
                      : job.status === "failed" || job.status === "cancelled"
                      ? "bg-red-500/15 text-red-600 dark:text-red-400 border-0 text-[10px] capitalize"
                      : "bg-blue-500/15 text-[#2563EB] dark:text-blue-300 border-0 text-[10px] capitalize"
                  }
                >
                  {job.status}
                </Badge>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
