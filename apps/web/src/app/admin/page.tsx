"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Ban, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { AdminBackdrop } from "@/components/admin/AdminBackdrop";
import { AdminShell } from "@/components/admin/AdminShell";
import { OverviewPanel } from "@/components/admin/panels/OverviewPanel";
import { AnalyticsPanel } from "@/components/admin/panels/AnalyticsPanel";
import { RolesPermissionsPanel, UsersPanel } from "@/components/admin/panels/UsersAndRolesPanels";
import { JobsPanel, ToolsPanel } from "@/components/admin/panels/ToolsAndJobsPanels";
import { PaymentsPanel, PlansPanel, RevenueReportsPanel } from "@/components/admin/panels/BillingPanels";
import { MonetizationPanel } from "@/components/admin/panels/MonetizationPanel";
import { EmailAutomationPanel } from "@/components/admin/panels/EmailAutomationPanel";
import { AuditLogsPanel, Security2FAPanel } from "@/components/admin/panels/SecurityAndAuditPanels";
import {
  ReadOnlySettingsPanel,
  SupportOverviewPanel,
  SystemHealthPanel,
} from "@/components/admin/panels/SystemAndSettingsPanels";
import { ContactMessagesPanel } from "@/components/admin/support/ContactMessagesPanel";
import { EmailTemplatesPanel } from "@/components/admin/support/EmailTemplatesPanel";
import { EmailSettingsPanel } from "@/components/admin/support/EmailSettingsPanel";
import { NotificationLogsPanel } from "@/components/admin/support/NotificationLogsPanel";
import { LegalContentPanel } from "@/components/admin/legal/LegalContentPanel";
import type {
  AdminAnalyticsData,
  AdminModuleId,
  AdminPaymentItem,
  AdminStats,
  AdminSubscriptionItem,
  AdminSystemHealth,
  AdminUserProfile,
  AuditLogItem,
  ContactStatsSummary,
  JobItem,
  PlanItem,
  ToolItem,
} from "@/components/admin/admin-types";

export default function AdminDashboardPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [adminUser, setAdminUser] = useState<AdminUserProfile | null>(null);
  const [activeModule, setActiveModule] = useState<AdminModuleId>("overview");
  const [globalSearch, setGlobalSearch] = useState("");

  const [stats, setStats] = useState<AdminStats | null>(null);
  const [analytics, setAnalytics] = useState<AdminAnalyticsData | null>(null);
  const [users, setUsers] = useState<AdminUserProfile[]>([]);
  const [tools, setTools] = useState<ToolItem[]>([]);
  const [jobs, setJobs] = useState<JobItem[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogItem[]>([]);
  const [plans, setPlans] = useState<PlanItem[]>([]);
  const [subscriptions, setSubscriptions] = useState<AdminSubscriptionItem[]>([]);
  const [payments, setPayments] = useState<AdminPaymentItem[]>([]);
  const [systemHealth, setSystemHealth] = useState<AdminSystemHealth | null>(null);
  const [contactStats, setContactStats] = useState<ContactStatsSummary | null>(null);

  const loadAdminData = useCallback(
    async (isManualRefresh = false) => {
      if (isManualRefresh) setRefreshing(true);
      try {
        const meRes = await fetch("/api/v1/admin/auth/me", { credentials: "include" });
        if (!meRes.ok) {
          router.replace("/admin/login");
          return;
        }
        const meData: AdminUserProfile = await meRes.json();
        if (meData.role !== "admin") {
          setIsAdmin(false);
          setLoading(false);
          return;
        }
        setAdminUser(meData);
        setIsAdmin(true);

        const [
          statsRes,
          analyticsRes,
          usersRes,
          toolsRes,
          jobsRes,
          logsRes,
          plansRes,
          subsRes,
          paymentsRes,
          healthRes,
          contactStatsRes,
        ] = await Promise.all([
          fetch("/api/v1/admin/dashboard", { credentials: "include" }),
          fetch("/api/v1/admin/analytics", { credentials: "include" }),
          fetch("/api/v1/admin/users?limit=100", { credentials: "include" }),
          fetch("/api/v1/admin/tools", { credentials: "include" }),
          fetch("/api/v1/admin/jobs?limit=100", { credentials: "include" }),
          fetch("/api/v1/admin/audit-logs?limit=100", { credentials: "include" }),
          fetch("/api/v1/plans", { credentials: "include" }),
          fetch("/api/v1/admin/subscriptions?limit=100", { credentials: "include" }),
          fetch("/api/v1/admin/payments?limit=100", { credentials: "include" }),
          fetch("/api/v1/admin/system-health", { credentials: "include" }),
          fetch("/api/v1/admin/support/messages/stats", { credentials: "include" }),
        ]);

        if (statsRes.ok) setStats(await statsRes.json());
        if (analyticsRes.ok) setAnalytics(await analyticsRes.json());
        if (usersRes.ok) setUsers(await usersRes.json());
        if (toolsRes.ok) setTools(await toolsRes.json());
        if (jobsRes.ok) setJobs(await jobsRes.json());
        if (logsRes.ok) setAuditLogs(await logsRes.json());
        if (plansRes.ok) setPlans(await plansRes.json());
        if (subsRes.ok) setSubscriptions(await subsRes.json());
        if (paymentsRes.ok) setPayments(await paymentsRes.json());
        if (healthRes.ok) setSystemHealth(await healthRes.json());
        if (contactStatsRes.ok) setContactStats(await contactStatsRes.json());
      } catch {
        setIsAdmin(false);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [router]
  );

  useEffect(() => {
    loadAdminData();
  }, [loadAdminData]);

  const handleUpdateUser = async (
    userId: string,
    payload: { role?: string; status?: string }
  ) => {
    const res = await fetch(`/api/v1/admin/users/${userId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify(payload),
    });
    if (res.ok) {
      const updated: AdminUserProfile = await res.json();
      setUsers((prev) => prev.map((u) => (u.id === userId ? updated : u)));
      const logsRes = await fetch("/api/v1/admin/audit-logs?limit=100", { credentials: "include" });
      if (logsRes.ok) setAuditLogs(await logsRes.json());
    }
  };

  const handleUpdateTool = async (
    toolId: string,
    payload: { enabled?: boolean; max_file_mb?: number; timeout_seconds?: number }
  ) => {
    const res = await fetch(`/api/v1/admin/tools/${toolId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify(payload),
    });
    if (res.ok) {
      const updated: ToolItem = await res.json();
      setTools((prev) => prev.map((t) => (t.id === toolId ? updated : t)));
      const logsRes = await fetch("/api/v1/admin/audit-logs?limit=100", { credentials: "include" });
      if (logsRes.ok) setAuditLogs(await logsRes.json());
    }
  };

  const handleCancelJob = async (jobId: string) => {
    const res = await fetch(`/api/v1/admin/jobs/${jobId}/cancel`, {
      method: "POST",
      credentials: "include",
    });
    if (res.ok) {
      setJobs((prev) =>
        prev.map((j) => (j.id === jobId ? { ...j, status: "cancelled" } : j))
      );
      const logsRes = await fetch("/api/v1/admin/audit-logs?limit=100", { credentials: "include" });
      if (logsRes.ok) setAuditLogs(await logsRes.json());
    }
  };

  const handleLogout = async () => {
    await fetch("/api/v1/admin/auth/logout", {
      method: "POST",
      credentials: "include",
    }).catch(() => null);
    router.replace("/admin/login");
    router.refresh();
  };

  if (loading) {
    return (
      <div className="relative min-h-screen flex items-center justify-center p-6">
        <AdminBackdrop />
        <div className="relative z-10 w-full max-w-4xl glass-surface rounded-[20px] p-8 flex flex-col gap-6">
          <div className="flex items-center gap-3">
            <Loader2 className="size-5 animate-spin text-[#2563EB]" />
            <span className="text-sm font-medium text-[#111827] dark:text-[#F8FAFC]">
              Verifying administrator session...
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <Skeleton className="h-28 rounded-2xl" />
            <Skeleton className="h-28 rounded-2xl" />
            <Skeleton className="h-28 rounded-2xl" />
            <Skeleton className="h-28 rounded-2xl" />
          </div>
        </div>
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="relative min-h-screen flex items-center justify-center p-6">
        <AdminBackdrop />
        <div className="relative z-10 glass-surface-strong rounded-[20px] p-8 max-w-md w-full text-center flex flex-col items-center gap-4">
          <div className="size-12 rounded-2xl bg-red-500/15 text-red-600 dark:text-red-400 flex items-center justify-center">
            <Ban className="size-6" />
          </div>
          <h1 className="text-xl font-bold text-[#111827] dark:text-[#F8FAFC]">
            Access Denied
          </h1>
          <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
            Administrative privileges are required to view this console.
          </p>
          <div className="flex items-center gap-2 pt-2">
            <Button asChild variant="outline" className="rounded-xl text-xs">
              <Link href="/">Return Home</Link>
            </Button>
            <Button asChild className="rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs">
              <Link href="/admin/login">Admin Sign In</Link>
            </Button>
          </div>
        </div>
      </div>
    );
  }

  const failedJobsCount = jobs.filter((j) => j.status === "failed").length;
  const openTicketsCount =
    (contactStats?.new ?? 0) +
    (contactStats?.open ?? 0) +
    (contactStats?.in_progress ?? 0);

  return (
    <AdminShell
      activeModule={activeModule}
      onSelectModule={setActiveModule}
      adminUser={adminUser}
      globalSearch={globalSearch}
      onGlobalSearchChange={setGlobalSearch}
      onRefresh={() => loadAdminData(true)}
      refreshing={refreshing}
      onLogout={handleLogout}
      counts={{
        users: users.length,
        tools: tools.length,
        jobs: jobs.length,
        failedJobs: failedJobsCount,
        openTickets: openTicketsCount,
        auditLogs: auditLogs.length,
      }}
    >
      {activeModule === "overview" && (
        <OverviewPanel
          stats={stats}
          analytics={analytics}
          jobs={jobs}
          systemHealth={systemHealth}
          onNavigate={setActiveModule}
        />
      )}

      {activeModule === "analytics" && <AnalyticsPanel analytics={analytics} />}

      {activeModule === "users" && (
        <UsersPanel
          users={users}
          currentAdminId={adminUser?.id}
          externalFilter={globalSearch}
          onUpdateUser={handleUpdateUser}
        />
      )}

      {activeModule === "roles" && <RolesPermissionsPanel users={users} />}

      {activeModule === "tools" && (
        <ToolsPanel
          tools={tools}
          externalFilter={globalSearch}
          onUpdateTool={handleUpdateTool}
        />
      )}

      {activeModule === "jobs" && (
        <JobsPanel
          jobs={jobs}
          externalFilter={globalSearch}
          onCancelJob={handleCancelJob}
        />
      )}

      {activeModule === "failed-jobs" && (
        <JobsPanel
          jobs={jobs}
          onlyFailed
          externalFilter={globalSearch}
          onCancelJob={handleCancelJob}
        />
      )}

      {activeModule === "plans" && (
        <PlansPanel plans={plans} subscriptions={subscriptions} />
      )}
      {activeModule === "tool-limits" && (
        <MonetizationPanel initialTab="tool-limits" />
      )}
      {activeModule === "coupons" && (
        <MonetizationPanel initialTab="coupons" />
      )}
      {activeModule === "campaigns" && (
        <MonetizationPanel initialTab="campaigns" />
      )}
      {activeModule === "billing-settings" && (
        <MonetizationPanel initialTab="billing-settings" />
      )}
      {activeModule === "email-automations" && (
        <EmailAutomationPanel />
      )}

      {activeModule === "payments" && (
        <PaymentsPanel payments={payments} externalFilter={globalSearch} />
      )}

      {activeModule === "revenue" && (
        <RevenueReportsPanel stats={stats} analytics={analytics} payments={payments} />
      )}

      {activeModule === "support-overview" && (
        <SupportOverviewPanel
          contactStats={contactStats}
          onNavigate={setActiveModule}
        />
      )}

      {activeModule === "support-messages" && (
        <div className="glass-surface rounded-[20px] p-4 sm:p-5">
          <ContactMessagesPanel />
        </div>
      )}

      {activeModule === "support-templates" && (
        <div className="glass-surface rounded-[20px] p-4 sm:p-5">
          <EmailTemplatesPanel />
        </div>
      )}

      {activeModule === "support-settings" && (
        <div className="glass-surface rounded-[20px] p-4 sm:p-5">
          <EmailSettingsPanel />
        </div>
      )}

      {activeModule === "support-logs" && (
        <div className="glass-surface rounded-[20px] p-4 sm:p-5">
          <NotificationLogsPanel />
        </div>
      )}

      {activeModule === "legal-content" && (
        <div className="glass-surface rounded-[20px] p-4 sm:p-5">
          <LegalContentPanel />
        </div>
      )}

      {activeModule === "security" && (
        <Security2FAPanel
          totpEnabled={adminUser?.totp_enabled}
          onVerified={() => loadAdminData(true)}
        />
      )}

      {activeModule === "logs" && (
        <AuditLogsPanel logs={auditLogs} externalFilter={globalSearch} />
      )}

      {activeModule === "settings-general" && (
        <ReadOnlySettingsPanel mode="general" health={systemHealth} />
      )}

      {activeModule === "settings-api" && (
        <ReadOnlySettingsPanel mode="api" health={systemHealth} />
      )}

      {activeModule === "settings-storage" && (
        <ReadOnlySettingsPanel mode="storage" health={systemHealth} />
      )}

      {activeModule === "system-health" && (
        <SystemHealthPanel health={systemHealth} />
      )}
    </AdminShell>
  );
}
