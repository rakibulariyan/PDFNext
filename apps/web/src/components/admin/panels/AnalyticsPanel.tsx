"use client";

import React from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { AdminAnalyticsData } from "@/components/admin/admin-types";

interface AnalyticsPanelProps {
  analytics: AdminAnalyticsData | null;
}

export function AnalyticsPanel({ analytics }: AnalyticsPanelProps) {
  const dailyData = (analytics?.daily_metrics ?? []).map((d) => ({
    date: d.date.slice(5),
    completed: d.completed_jobs,
    failed: d.failed_jobs,
    total: d.total_jobs,
    revenue: Math.round(d.revenue_minor / 100),
  }));

  const statusData = Object.entries(analytics?.status_breakdown ?? {}).map(([status, count]) => ({
    status,
    count,
  }));

  const topTools = analytics?.top_tools ?? [];

  return (
    <div className="flex flex-col gap-5">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="glass-surface rounded-[20px] p-5 flex flex-col gap-3">
          <div>
            <h2 className="text-sm font-semibold text-[#111827] dark:text-[#F8FAFC]">
              Job Completion vs Failures (14 Days)
            </h2>
            <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
              Aggregated from PostgreSQL `jobs` table
            </p>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={dailyData} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                <defs>
                  <linearGradient id="completedGrad" x1="0" y1="0" x2="0" y2="1">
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
                <Area type="monotone" dataKey="completed" name="Completed" stroke="#2563EB" fill="url(#completedGrad)" strokeWidth={2} />
                <Area type="monotone" dataKey="failed" name="Failed" stroke="#EF4444" fill="transparent" strokeWidth={2} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="glass-surface rounded-[20px] p-5 flex flex-col gap-3">
          <div>
            <h2 className="text-sm font-semibold text-[#111827] dark:text-[#F8FAFC]">
              Top PDF Tools by Server Volume
            </h2>
            <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
              Most frequently invoked server tools
            </p>
          </div>
          <div className="h-64 w-full">
            {topTools.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-[#64748B] dark:text-[#94A3B8]">
                No tool usage records yet.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={topTools} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" />
                  <XAxis dataKey="tool_name" tick={{ fontSize: 10, fill: "#64748B" }} axisLine={false} tickLine={false} />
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
                  <Bar dataKey="count" name="Jobs" fill="#3B82F6" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>
      </div>

      <div className="glass-surface rounded-[20px] p-5 flex flex-col gap-3">
        <div>
          <h2 className="text-sm font-semibold text-[#111827] dark:text-[#F8FAFC]">
            Job Status Distribution
          </h2>
          <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
            Breakdown of all jobs across lifecycle states
          </p>
        </div>
        <div className="h-56 w-full">
          {statusData.length === 0 ? (
            <div className="h-full flex items-center justify-center text-xs text-[#64748B] dark:text-[#94A3B8]">
              No job status data available yet.
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={statusData} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" />
                <XAxis dataKey="status" tick={{ fontSize: 11, fill: "#64748B" }} axisLine={false} tickLine={false} />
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
                <Bar dataKey="count" name="Count" fill="#2563EB" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>
    </div>
  );
}
