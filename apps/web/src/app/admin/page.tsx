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
} from "lucide-react";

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

  // Active sub-tab
  const [activeTab, setActiveTab] = useState<"overview" | "tools" | "jobs" | "security" | "logs">("overview");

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
    <div className="container max-w-6xl py-10 space-y-8">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between border-b pb-5">
        <div>
          <h1 className="text-3xl font-bold tracking-tight flex items-center gap-2">
            <Shield className="size-7 text-primary" />
            PDFFlow Admin Portal
          </h1>
          <p className="text-muted-foreground text-sm">
            System overview, operational quotas, job monitoring, and audit log
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Badge variant="outline" className="text-xs bg-primary/10 text-primary border-primary/20">
            Role: Admin
          </Badge>
          <Button variant="outline" size="sm" onClick={loadAdminData}>
            Refresh Data
          </Button>
        </div>
      </div>

      {/* Navigation tabs */}
      <div className="flex gap-2 border-b overflow-x-auto pb-2 text-sm font-medium">
        <button
          onClick={() => setActiveTab("overview")}
          className={`px-3 py-1.5 rounded-md transition-colors ${
            activeTab === "overview" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"
          }`}
        >
          Overview
        </button>
        <button
          onClick={() => setActiveTab("tools")}
          className={`px-3 py-1.5 rounded-md transition-colors ${
            activeTab === "tools" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"
          }`}
        >
          Tools ({tools.length})
        </button>
        <button
          onClick={() => setActiveTab("jobs")}
          className={`px-3 py-1.5 rounded-md transition-colors ${
            activeTab === "jobs" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"
          }`}
        >
          Recent Jobs ({jobs.length})
        </button>
        <button
          onClick={() => setActiveTab("security")}
          className={`px-3 py-1.5 rounded-md transition-colors ${
            activeTab === "security" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"
          }`}
        >
          2FA Security
        </button>
        <button
          onClick={() => setActiveTab("logs")}
          className={`px-3 py-1.5 rounded-md transition-colors ${
            activeTab === "logs" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"
          }`}
        >
          Audit Logs ({auditLogs.length})
        </button>
      </div>

      {/* Tab 1: Overview */}
      {activeTab === "overview" && stats && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium">Total Registered Users</CardTitle>
              <Users className="size-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{stats.total_users}</div>
              <p className="text-xs text-muted-foreground">Accounts created</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium">Active Subscriptions</CardTitle>
              <Activity className="size-4 text-primary" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{stats.active_subscriptions}</div>
              <p className="text-xs text-muted-foreground">Pro monthly members</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium">Total Jobs Processed</CardTitle>
              <Layers className="size-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{stats.total_jobs}</div>
              <p className="text-xs text-muted-foreground">
                {stats.completed_jobs} completed • {stats.failed_jobs} failed
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium">Total Revenue</CardTitle>
              <DollarSign className="size-4 text-success" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">₹{stats.total_revenue_minor / 100}</div>
              <p className="text-xs text-muted-foreground">Captured payments</p>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Tab 2: Tools Management */}
      {activeTab === "tools" && (
        <Card>
          <CardHeader>
            <CardTitle>Tool Configurations & Operational Status</CardTitle>
            <CardDescription>Enable, disable, or adjust execution limits per tool</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="divide-y">
              {tools.map((t) => (
                <div key={t.id} className="py-3.5 flex items-center justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-foreground">{t.name}</span>
                      <Badge variant="outline" className="text-xs capitalize">{t.category}</Badge>
                      <Badge variant="secondary" className="text-[10px] uppercase">{t.processing_mode}</Badge>
                    </div>
                    <p className="text-xs text-muted-foreground mt-1">
                      Max file: {t.max_file_mb} MB • Timeout: {t.timeout_seconds}s
                    </p>
                  </div>
                  <Button
                    variant={t.enabled ? "outline" : "secondary"}
                    size="sm"
                    onClick={() => handleToggleTool(t)}
                  >
                    {t.enabled ? "Disable Tool" : "Enable Tool"}
                  </Button>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Tab 3: Recent Jobs */}
      {activeTab === "jobs" && (
        <Card>
          <CardHeader>
            <CardTitle>Recent Processing Jobs</CardTitle>
            <CardDescription>Inspect job execution states across guest and registered users</CardDescription>
          </CardHeader>
          <CardContent>
            {jobs.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-6">No jobs processed yet.</p>
            ) : (
              <div className="divide-y text-sm">
                {jobs.map((j) => (
                  <div key={j.id} className="py-3 flex items-center justify-between gap-4">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-medium">{j.tool_slug}</span>
                        <Badge
                          variant={
                            j.status === "completed"
                              ? "default"
                              : j.status === "failed" || j.status === "cancelled"
                              ? "destructive"
                              : "secondary"
                          }
                          className="capitalize text-xs"
                        >
                          {j.status}
                        </Badge>
                      </div>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        {new Date(j.created_at).toLocaleString()} • Size: {(j.input_bytes / 1024).toFixed(1)} KB
                      </p>
                    </div>
                    {j.status !== "cancelled" && j.status !== "completed" && (
                      <Button
                        variant="destructive"
                        size="sm"
                        onClick={() => handleCancelJob(j.id)}
                      >
                        Cancel Job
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
        <Card className="max-w-xl">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <KeyRound className="size-5 text-primary" /> Two-Factor Authentication (TOTP)
            </CardTitle>
            <CardDescription>Secure administrative access using standard authenticator apps</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {totpSuccess && (
              <Alert variant="default" className="border-success/30 bg-success/5 text-success">
                <CheckCircle2 className="size-4" />
                <AlertDescription>{totpSuccess}</AlertDescription>
              </Alert>
            )}

            {totpError && (
              <Alert variant="destructive">
                <AlertCircle className="size-4" />
                <AlertDescription>{totpError}</AlertDescription>
              </Alert>
            )}

            {!totpSetup ? (
              <div className="space-y-3">
                <p className="text-sm text-muted-foreground">
                  Protect admin operations by requiring a 6-digit one-time password generated by Google Authenticator, Authy, or 1Password.
                </p>
                <Button onClick={handleSetup2FA}>Configure 2FA</Button>
              </div>
            ) : (
              <div className="space-y-4 border p-4 rounded-lg bg-muted/20">
                <p className="text-sm font-semibold">Step 1: Enter Secret into Authenticator App</p>
                <div className="p-2.5 rounded bg-muted font-mono text-xs select-all break-all">
                  {totpSetup.secret}
                </div>
                <p className="text-xs text-muted-foreground">
                  Or use URI: <span className="font-mono">{totpSetup.provisioning_uri}</span>
                </p>

                <div className="space-y-2 pt-2">
                  <Label htmlFor="totpCode">Step 2: Enter 6-digit Code</Label>
                  <div className="flex gap-2">
                    <Input
                      id="totpCode"
                      placeholder="123456"
                      maxLength={6}
                      value={totpCode}
                      onChange={(e) => setTotpCode(e.target.value)}
                    />
                    <Button onClick={handleVerify2FA}>Verify & Enable</Button>
                  </div>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Tab 5: Audit Logs */}
      {activeTab === "logs" && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <FileText className="size-5 text-muted-foreground" /> Immutable Audit Log
            </CardTitle>
            <CardDescription>All administrative mutations and access changes are recorded</CardDescription>
          </CardHeader>
          <CardContent>
            {auditLogs.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-6">No audit logs recorded yet.</p>
            ) : (
              <div className="divide-y text-xs">
                {auditLogs.map((log) => (
                  <div key={log.id} className="py-2.5 space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-foreground uppercase">{log.action}</span>
                      <span className="text-muted-foreground">{new Date(log.created_at).toLocaleString()}</span>
                    </div>
                    <p className="text-muted-foreground">
                      Target: <span className="font-medium text-foreground">{log.target_entity}</span> ({log.target_id})
                    </p>
                    {log.changes && (
                      <pre className="p-1.5 rounded bg-muted text-[10px] overflow-x-auto">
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
  );
}
