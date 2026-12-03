"use client";

import React from "react";
import {
  Activity,
  Bell,
  CheckCircle2,
  Database,
  HardDrive,
  Headphones,
  Mail,
  MessageSquare,
  Settings,
  Sliders,
  Webhook,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type {
  AdminModuleId,
  AdminSystemHealth,
  ContactStatsSummary,
} from "@/components/admin/admin-types";

export function SupportOverviewPanel({
  contactStats,
  onNavigate,
}: {
  contactStats: ContactStatsSummary | null;
  onNavigate: (id: AdminModuleId) => void;
}) {
  const cards = [
    { label: "Total Tickets", value: contactStats?.total ?? 0 },
    { label: "New", value: contactStats?.new ?? 0 },
    { label: "Open / In Progress", value: (contactStats?.open ?? 0) + (contactStats?.in_progress ?? 0) },
    { label: "Resolved / Closed", value: (contactStats?.resolved ?? 0) + (contactStats?.closed ?? 0) },
  ];

  const shortcuts: Array<{ id: AdminModuleId; label: string; desc: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: "support-messages", label: "Contact Messages", desc: "Triage, reply, and export support tickets", icon: MessageSquare },
    { id: "support-templates", label: "Email Templates", desc: "Manage automated ticket & reply templates", icon: Mail },
    { id: "support-settings", label: "Email Settings", desc: "Configure SMTP host, sender, and test delivery", icon: Sliders },
    { id: "support-logs", label: "Notification Logs", desc: "Audit outbound email delivery status", icon: Bell },
  ];

  return (
    <div className="flex flex-col gap-5">
      <div className="glass-surface rounded-[20px] p-5 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="size-10 rounded-xl bg-[#2563EB]/12 text-[#2563EB] dark:text-[#3B82F6] flex items-center justify-center">
            <Headphones className="size-5" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-[#111827] dark:text-[#F8FAFC]">
              Support Management
            </h2>
            <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
              Unified customer support desk, SMTP delivery, and notification auditing
            </p>
          </div>
        </div>
        <Button
          size="sm"
          onClick={() => onNavigate("support-messages")}
          className="rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs"
        >
          Open Inbox
        </Button>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {cards.map((c) => (
          <div key={c.label} className="glass-surface rounded-[18px] p-4 flex flex-col gap-1">
            <span className="text-xs text-[#64748B] dark:text-[#94A3B8]">{c.label}</span>
            <span className="text-2xl font-bold tabular-nums text-[#111827] dark:text-[#F8FAFC]">
              {c.value}
            </span>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {shortcuts.map((s) => {
          const Icon = s.icon;
          return (
            <button
              key={s.id}
              type="button"
              onClick={() => onNavigate(s.id)}
              className="text-left glass-surface glass-interactive rounded-[18px] p-5 flex items-start gap-3.5"
            >
              <div className="size-9 rounded-xl bg-[#2563EB]/12 text-[#2563EB] dark:text-[#3B82F6] flex items-center justify-center shrink-0">
                <Icon className="size-4" />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-[#111827] dark:text-[#F8FAFC]">
                  {s.label}
                </h3>
                <p className="text-xs text-[#64748B] dark:text-[#94A3B8] mt-1">{s.desc}</p>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function SystemHealthPanel({ health }: { health: AdminSystemHealth | null }) {
  const rows = [
    { label: "FastAPI Service", status: health?.api_status ?? "unknown", icon: Activity },
    { label: "PostgreSQL Database", status: health?.database_status ?? "unknown", icon: Database },
    { label: "Redis Queue", status: health?.redis_status ?? "unknown", icon: Webhook },
    { label: "Temporary File Storage", status: health?.storage_status ?? "unknown", icon: HardDrive },
  ];

  return (
    <div className="flex flex-col gap-5">
      <div className="glass-surface rounded-[20px] p-5 flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-[#111827] dark:text-[#F8FAFC]">
              System Health
            </h2>
            <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
              Live connectivity and storage diagnostics from `/api/v1/admin/system-health`
            </p>
          </div>
          <Badge variant="secondary" className="text-[11px] font-mono">
            v{health?.version ?? "â€”"} â€¢ {health?.environment ?? "â€”"}
          </Badge>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {rows.map((r) => {
            const Icon = r.icon;
            const ok = r.status === "healthy";
            return (
              <div
                key={r.label}
                className="rounded-2xl bg-white/70 dark:bg-[#111827]/70 border border-white/80 dark:border-white/10 p-4 flex items-center justify-between"
              >
                <div className="flex items-center gap-3">
                  <Icon className="size-4 text-[#2563EB] dark:text-[#3B82F6]" />
                  <span className="text-xs font-semibold text-[#111827] dark:text-[#F8FAFC]">
                    {r.label}
                  </span>
                </div>
                <Badge
                  variant="secondary"
                  className={
                    ok
                      ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-0 text-[10px] capitalize"
                      : "bg-amber-500/15 text-amber-700 dark:text-amber-400 border-0 text-[10px] capitalize"
                  }
                >
                  {r.status}
                </Badge>
              </div>
            );
          })}
        </div>

        {health?.storage_free_mb != null && health?.storage_total_mb != null && (
          <div className="rounded-2xl bg-white/70 dark:bg-[#111827]/70 border border-white/80 dark:border-white/10 p-4 flex items-center justify-between text-xs">
            <span className="text-[#64748B] dark:text-[#94A3B8]">Storage Disk Capacity</span>
            <span className="font-semibold tabular-nums text-[#111827] dark:text-[#F8FAFC]">
              {(health.storage_free_mb / 1024).toFixed(1)} GB free of{" "}
              {(health.storage_total_mb / 1024).toFixed(1)} GB
            </span>
          </div>
        )}
      </div>
    </div>
  );
}

export function ReadOnlySettingsPanel({
  mode,
  health,
}: {
  mode: "general" | "api" | "storage";
  health: AdminSystemHealth | null;
}) {
  const configs = {
    general: {
      title: "General Settings",
      subtitle: "Runtime environment and application identity (server-managed)",
      icon: Settings,
      items: [
        { key: "Application Name", value: "PDFNext" },
        { key: "API Version", value: health?.version ?? "1.0.0" },
        { key: "Environment", value: health?.environment ?? "development" },
        { key: "Authentication", value: "HttpOnly Session Cookie + Argon2id + Admin TOTP 2FA" },
      ],
    },
    api: {
      title: "API Settings",
      subtitle: "API routing, rate-limit policy, and webhook verification (read-only)",
      icon: Webhook,
      items: [
        { key: "API Base Prefix", value: "/api/v1" },
        { key: "Admin Authorization", value: "Server-side RBAC (`require_admin`)" },
        { key: "Payment Webhooks", value: "HMAC SHA-256 signature + DB idempotency" },
        { key: "CORS & CSRF Policy", value: "Strict origin allowlist & SameSite cookies" },
      ],
    },
    storage: {
      title: "Storage Settings",
      subtitle: "Private temporary file storage and automated 60-minute cleanup policy",
      icon: HardDrive,
      items: [
        { key: "Storage Isolation", value: "Private directory outside web root (UUID filenames)" },
        { key: "Cleanup Schedule", value: "Automated 60-minute expiration & reconciliation" },
        { key: "Storage Status", value: health?.storage_status ?? "healthy" },
        {
          key: "Available Space",
          value:
            health?.storage_free_mb != null
              ? `${(health.storage_free_mb / 1024).toFixed(1)} GB free`
              : "Checked on server",
        },
      ],
    },
  }[mode];

  const Icon = configs.icon;

  return (
    <div className="glass-surface rounded-[20px] p-5 flex flex-col gap-4">
      <div className="flex items-center gap-3">
        <div className="size-9 rounded-xl bg-[#2563EB]/12 text-[#2563EB] dark:text-[#3B82F6] flex items-center justify-center">
          <Icon className="size-4" />
        </div>
        <div>
          <h2 className="text-base font-semibold text-[#111827] dark:text-[#F8FAFC]">
            {configs.title}
          </h2>
          <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">{configs.subtitle}</p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {configs.items.map((item) => (
          <div
            key={item.key}
            className="rounded-2xl bg-white/70 dark:bg-[#111827]/70 border border-white/80 dark:border-white/10 p-4 flex flex-col gap-1"
          >
            <span className="text-[11px] font-medium text-[#64748B] dark:text-[#94A3B8]">
              {item.key}
            </span>
            <span className="text-xs font-semibold text-[#111827] dark:text-[#F8FAFC] flex items-center gap-1.5">
              <CheckCircle2 className="size-3.5 text-emerald-500 shrink-0" />
              {item.value}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
