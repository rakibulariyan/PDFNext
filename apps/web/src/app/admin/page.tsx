"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  Loader2,
  Users,
  Shield,
  Layers,
  Activity,
  DollarSign,
  AlertCircle,
  CheckCircle2,
  Lock,
  KeyRound,
  FileText,
  Clock,
  Ban,
  MessageSquare,
  Mail,
  Settings,
  Bell,
} from "lucide-react";
import { ContactMessagesPanel } from "@/components/admin/support/ContactMessagesPanel";
import { EmailTemplatesPanel } from "@/components/admin/support/EmailTemplatesPanel";
import { EmailSettingsPanel } from "@/components/admin/support/EmailSettingsPanel";
import { NotificationLogsPanel } from "@/components/admin/support/NotificationLogsPanel";
import { LegalContentPanel } from "@/components/admin/legal/LegalContentPanel";

interface AdminStats {
  total_users: number;
  active_subscriptions: number;
  total_jobs: number;
  completed_jobs: number;
  failed_jobs: number;
  total_revenue_minor: number;
  currency: string;
}

interface ToolItem {
  id: string;
  slug: string;
  name: string;
  category: string;
  processing_mode: string;
  enabled: boolean;
  max_file_mb: number;
  timeout_seconds: number;
}

interface JobItem {
  id: string;
  tool_slug: string;
  user_id?: string | null;
  status: string;
  progress: number;
  input_bytes: number;
  created_at: string;
}

interface AuditLogItem {
  id: string;
  action: string;
  target_entity: string;
  target_id: string;
  changes?: Record<string, any> | null;
  created_at: string;
}

export default function AdminDashboardPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [isAdmin, setIsAdmin] = useState(false);
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [tools, setTools] = useState<ToolItem[]>([]);
  const [jobs, setJobs] = useState<JobItem[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogItem[]>([]);

  // 2FA state
  const [totpSetup, setTotpSetup] = useState<{ secret: string; provisioning_uri: string } | null>(null);
  const [totpCode, setTotpCode] = useState("");
  const [totpSuccess, setTotpSuccess] = useState<string | null>(null);
  const [totpError, setTotpError] = useState<string | null>(null);

  // Active section
  const [activeTab, setActiveTab] = useState<
    | "overview"
    | "tools"
    | "jobs"
    | "security"
    | "logs"
    | "support-messages"
    | "support-templates"
    | "support-settings"
    | "support-logs"
    | "legal-content"
  >("overview");

  const loadAdminData = async () => {
    try {
      const meRes = await fetch("/api/v1/auth/me", { credentials: "include" });
      if (!meRes.ok) {
        router.push("/login?redirect=/admin");
        return;
      }
      const meData = await meRes.json();
      if (meData.role !== "admin") {
        setIsAdmin(false);
        setLoading(false);
        return;
      }
      setIsAdmin(true);

      const [statsRes, toolsRes, jobsRes, logsRes] = await Promise.all([
        fetch("/api/v1/admin/dashboard", { credentials: "include" }),
        fetch("/api/v1/admin/tools", { credentials: "include" }),
        fetch("/api/v1/admin/jobs", { credentials: "include" }),
        fetch("/api/v1/admin/audit-logs", { credentials: "include" }),
      ]);

      if (statsRes.ok) setStats(await statsRes.json());
      if (toolsRes.ok) setTools(await toolsRes.json());
      if (jobsRes.ok) setJobs(await jobsRes.json());
      if (logsRes.ok) setAuditLogs(await logsRes.json());
    } catch {
      setIsAdmin(false);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAdminData();
  }, [router]);

  const handleToggleTool = async (tool: ToolItem) => {
    try {
      const res = await fetch(`/api/v1/admin/tools/${tool.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ enabled: !tool.enabled }),
      });
      if (res.ok) {
        const updated = await res.json();
        setTools((prev) => prev.map((t) => (t.id === tool.id ? updated : t)));
      }
    } catch {
      // Ignored
    }
  };

  const handleCancelJob = async (jobId: string) => {
    try {
      const res = await fetch(`/api/v1/admin/jobs/${jobId}/cancel`, {
        method: "POST",
        credentials: "include",
      });
      if (res.ok) {
        setJobs((prev) =>
          prev.map((j) => (j.id === jobId ? { ...j, status: "cancelled" } : j))
        );
      }
    } catch {
      // Ignored
    }
  };

  const handleSetup2FA = async () => {
    setTotpError(null);
    setTotpSuccess(null);
    try {
      const res = await fetch("/api/v1/admin/2fa/setup", {
        method: "POST",
        credentials: "include",
      });
      if (res.ok) {
        setTotpSetup(await res.json());
      }
    } catch (err: any) {
      setTotpError(err.message || "Failed to initialize 2FA setup.");
    }
  };

  const handleVerify2FA = async () => {
    setTotpError(null);
    try {
      const res = await fetch("/api/v1/admin/2fa/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ code: totpCode }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.detail?.error?.message || "Invalid 2FA verification code.");
      }
      setTotpSuccess("Two-Factor Authentication is now actively protecting your admin account.");
      setTotpSetup(null);
      setTotpCode("");
    } catch (err: any) {
      setTotpError(err.message || "Verification failed.");
    }
  };

  if (loading) {
    return (
      <div className="container flex min-h-[calc(100vh-14rem)] items-center justify-center py-12">
        <Loader2 className="size-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="container max-w-md py-16 text-center space-y-4">
        <div className="flex justify-center">
          <Ban className="size-12 text-destructive" />
        </div>
        <h1 className="text-2xl font-bold">Access Denied</h1>
        <p className="text-muted-foreground text-sm">
          You do not have administrative privileges to access this area.
        </p>
        <Button asChild>
          <Link href="/">Return to Homepage</Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="container max-w-7xl py-10 space-y-8">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between border-b pb-5">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground flex items-center gap-2">
            <Shield className="size-5 text-primary" />
            PDFFlow admin portal
          </h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            System overview, operational quotas, support management, and audit log
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-[11px] font-medium px-2 py-0.5 rounded bg-primary/10 text-primary">
            Admin
          </span>
          <Button variant="outline" size="sm" className="h-8 text-xs" onClick={loadAdminData}>
            Refresh data
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Sidebar Navigation */}
        <aside className="lg:col-span-3 space-y-5 rounded-2xl border bg-card p-4">
          <div className="space-y-1">
            <p className="px-2.5 text-[11px] font-mono font-semibold uppercase tracking-wider text-muted-foreground">
              Platform
            </p>
            {[
              { id: "overview", label: "Overview", icon: Activity },
              { id: "tools", label: `Tools (${tools.length})`, icon: Layers },
              { id: "jobs", label: `Recent jobs (${jobs.length})`, icon: FileText },
              { id: "security", label: "2FA security", icon: KeyRound },
              { id: "logs", label: `Audit logs (${auditLogs.length})`, icon: Clock },
            ].map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id as typeof activeTab)}
                  className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs transition-colors ${
                    isActive
                      ? "bg-[#2563EB] text-white font-semibold"
                      : "text-muted-foreground hover:text-foreground hover:bg-muted/50 font-medium"
                  }`}
                >
                  <Icon className="size-3.5 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>

          <div className="space-y-1 pt-3 border-t">
            <p className="px-2.5 text-[11px] font-mono font-semibold uppercase tracking-wider text-muted-foreground">
              Support Management
            </p>
            {[
              { id: "support-messages", label: "Contact Messages", icon: MessageSquare },
              { id: "support-templates", label: "Email Templates", icon: Mail },
              { id: "support-settings", label: "Email Settings", icon: Settings },
              { id: "support-logs", label: "Notification Logs", icon: Bell },
              { id: "legal-content", label: "Legal Content", icon: FileText },
            ].map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id as typeof activeTab)}
                  className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs transition-colors ${
                    isActive
                      ? "bg-[#2563EB] text-white font-semibold"
                      : "text-muted-foreground hover:text-foreground hover:bg-muted/50 font-medium"
                  }`}
                >
                  <Icon className="size-3.5 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>
        </aside>

        {/* Main Content */}
        <div className="lg:col-span-9 space-y-6">
          {activeTab === "support-messages" && <ContactMessagesPanel />}
          {activeTab === "support-templates" && <EmailTemplatesPanel />}
          {activeTab === "support-settings" && <EmailSettingsPanel />}
          {activeTab === "support-logs" && <NotificationLogsPanel />}
          {activeTab === "legal-content" && <LegalContentPanel />}

      {/* Tab 1: Overview */}
      {activeTab === "overview" && stats && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Card className="border border-border/80 shadow-xs">
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-xs font-medium text-muted-foreground">Total registered users</CardTitle>
              <Users className="size-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-semibold tabular-nums text-foreground">{stats.total_users}</div>
              <p className="text-[11px] text-muted-foreground mt-0.5">Accounts created</p>
            </CardContent>
          </Card>

          <Card className="border border-border/80 shadow-xs">
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-xs font-medium text-muted-foreground">Active subscriptions</CardTitle>
              <Activity className="size-4 text-primary" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-semibold tabular-nums text-foreground">{stats.active_subscriptions}</div>
              <p className="text-[11px] text-muted-foreground mt-0.5">Pro monthly members</p>
            </CardContent>
          </Card>

          <Card className="border border-border/80 shadow-xs">
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-xs font-medium text-muted-foreground">Total jobs processed</CardTitle>
              <Layers className="size-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-semibold tabular-nums text-foreground">{stats.total_jobs}</div>
              <p className="text-[11px] text-muted-foreground mt-0.5 tabular-nums">
                {stats.completed_jobs} completed • {stats.failed_jobs} failed
              </p>
            </CardContent>
          </Card>

          <Card className="border border-border/80 shadow-xs">
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-xs font-medium text-muted-foreground">Total revenue</CardTitle>
              <DollarSign className="size-4 text-success" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-semibold tabular-nums text-foreground">₹{stats.total_revenue_minor / 100}</div>
              <p className="text-[11px] text-muted-foreground mt-0.5">Captured payments</p>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Tab 2: Tools Management */}
      {activeTab === "tools" && (
        <Card className="border border-border/80 shadow-xs">
          <CardHeader className="pb-3">
            <CardTitle className="text-base font-semibold text-foreground">Tool configurations & operational status</CardTitle>
            <CardDescription className="text-xs">Enable, disable, or adjust execution limits per tool</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="divide-y text-xs">
              {tools.map((t) => (
                <div key={t.id} className="py-3.5 flex items-center justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-foreground">{t.name}</span>
                      <span className="px-1.5 py-0.5 text-[10px] rounded bg-secondary text-foreground capitalize">{t.category}</span>
                      <span className="px-1.5 py-0.5 text-[10px] rounded bg-secondary text-muted-foreground">{t.processing_mode}</span>
                    </div>
                    <p className="text-[11px] text-muted-foreground mt-1 tabular-nums">
                      Max file: {t.max_file_mb} MB • Timeout: {t.timeout_seconds}s
                    </p>
                  </div>
                  <Button
                    variant={t.enabled ? "outline" : "secondary"}
                    size="sm"
                    className="h-8 text-xs"
                    onClick={() => handleToggleTool(t)}
                  >
                    {t.enabled ? "Disable tool" : "Enable tool"}
                  </Button>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Tab 3: Recent Jobs */}
      {activeTab === "jobs" && (
        <Card className="border border-border/80 shadow-xs">
          <CardHeader className="pb-3">
            <CardTitle className="text-base font-semibold text-foreground">Recent processing jobs</CardTitle>
            <CardDescription className="text-xs">Inspect job execution states across guest and registered users</CardDescription>
          </CardHeader>
          <CardContent>
            {jobs.length === 0 ? (
              <p className="text-xs text-muted-foreground text-center py-6">No jobs processed yet.</p>
            ) : (
              <div className="divide-y text-xs">
                {jobs.map((j) => (
                  <div key={j.id} className="py-3 flex items-center justify-between gap-4">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-medium text-foreground">{j.tool_slug}</span>
                        <span
                          className={`px-1.5 py-0.5 rounded text-[10px] font-medium capitalize ${
                            j.status === "completed"
                              ? "bg-success/15 text-success"
                              : j.status === "failed" || j.status === "cancelled"
                              ? "bg-destructive/15 text-destructive"
                              : "bg-secondary text-foreground"
                          }`}
                        >
                          {j.status}
                        </span>
                      </div>
                      <p className="text-[11px] text-muted-foreground mt-0.5 tabular-nums">
                        {new Date(j.created_at).toLocaleString()} • Size: {(j.input_bytes / 1024).toFixed(1)} KB
                      </p>
                    </div>
                    {j.status !== "cancelled" && j.status !== "completed" && (
                      <Button
                        variant="destructive"
                        size="sm"
                        className="h-8 text-xs"
                        onClick={() => handleCancelJob(j.id)}
                      >
                        Cancel job
                      </Button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Tab 4: 2FA Security */}
      {activeTab === "security" && (
        <Card className="max-w-xl border border-border/80 shadow-xs">
          <CardHeader className="pb-3">
            <CardTitle className="text-base font-semibold text-foreground flex items-center gap-2">
              <KeyRound className="size-4 text-primary" /> Two-factor authentication (TOTP)
            </CardTitle>
            <CardDescription className="text-xs">Secure administrative access using standard authenticator apps</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 text-xs">
            {totpSuccess && (
              <Alert variant="default" className="border-success/30 bg-success/5 text-success">
                <CheckCircle2 className="size-3.5" />
                <AlertDescription className="text-xs">{totpSuccess}</AlertDescription>
              </Alert>
            )}

            {totpError && (
              <Alert variant="destructive">
                <AlertCircle className="size-3.5" />
                <AlertDescription className="text-xs">{totpError}</AlertDescription>
              </Alert>
            )}

            {!totpSetup ? (
              <div className="space-y-3">
                <p className="text-muted-foreground leading-relaxed">
                  Protect admin operations by requiring a 6-digit one-time password generated by Google Authenticator, Authy, or 1Password.
                </p>
                <Button size="sm" className="h-8 text-xs" onClick={handleSetup2FA}>Configure 2FA</Button>
              </div>
            ) : (
              <div className="space-y-4 border border-border/70 p-4 rounded-xl bg-secondary/20">
                <p className="text-xs font-semibold text-foreground">Step 1: Enter Secret into Authenticator App</p>
                <div className="p-2.5 rounded bg-muted font-mono text-[11px] select-all break-all">
                  {totpSetup.secret}
                </div>
                <p className="text-[11px] text-muted-foreground">
                  Or use URI: <span className="font-mono">{totpSetup.provisioning_uri}</span>
                </p>

                <div className="space-y-2 pt-2">
                  <Label htmlFor="totpCode" className="text-xs">Step 2: Enter 6-digit code</Label>
                  <div className="flex gap-2">
                    <Input
                      id="totpCode"
                      placeholder="123456"
                      maxLength={6}
                      className="h-8 text-xs font-mono"
                      value={totpCode}
                      onChange={(e) => setTotpCode(e.target.value)}
                    />
                    <Button size="sm" className="h-8 text-xs" onClick={handleVerify2FA}>Verify & enable</Button>
                  </div>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Tab 5: Audit Logs */}
      {activeTab === "logs" && (
        <Card className="border border-border/80 shadow-xs">
          <CardHeader className="pb-3">
            <CardTitle className="text-base font-semibold text-foreground flex items-center gap-2">
              <FileText className="size-4 text-muted-foreground" /> Immutable audit log
            </CardTitle>
            <CardDescription className="text-xs">All administrative mutations and access changes are recorded</CardDescription>
          </CardHeader>
          <CardContent>
            {auditLogs.length === 0 ? (
              <p className="text-xs text-muted-foreground text-center py-6">No audit logs recorded yet.</p>
            ) : (
              <div className="divide-y text-xs">
                {auditLogs.map((log) => (
                  <div key={log.id} className="py-2.5 space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="font-medium text-foreground">{log.action}</span>
                      <span className="text-muted-foreground tabular-nums text-[11px]">{new Date(log.created_at).toLocaleString()}</span>
                    </div>
                    <p className="text-muted-foreground text-[11px]">
                      Target: <span className="font-medium text-foreground">{log.target_entity}</span> ({log.target_id})
                    </p>
                    {log.changes && (
                      <pre className="p-1.5 rounded bg-muted text-[10px] overflow-x-auto font-mono">
                        {JSON.stringify(log.changes, null, 2)}
                      </pre>
                    )}
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      )}
        </div>
      </div>
    </div>
  );
}
