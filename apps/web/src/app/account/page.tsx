"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { toast } from "sonner";
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  AlertCircle,
  CheckCircle2,
  CreditCard,
  FileText,
  Gauge,
  KeyRound,
  LayoutDashboard,
  Loader2,
  LogOut,
  MailCheck,
  MonitorSmartphone,
  Settings,
  Shield,
  Trash2,
  Unlink,
  Zap,
} from "lucide-react";
import { useAuth } from "@/components/auth/AuthContext";
import { GoogleLogo } from "@/components/auth/GoogleLogo";
import { PasswordStrength } from "@/components/auth/PasswordStrength";
import { EmailPreferencesSection } from "@/components/auth/EmailPreferencesSection";
import { AccountUsageSection } from "@/components/quota/AccountUsageSection";
import type { SessionItem } from "@/components/auth/types";
import { cn, formatCurrency } from "@/lib/utils";

interface SubscriptionData {
  id: string;
  status: string;
  current_period_end?: string | null;
  cancel_at_period_end: boolean;
  plan: {
    code: string;
    name: string;
    amount_minor: number;
    currency: string;
    entitlements: {
      max_file_mb: number;
      retention_hours: number;
      priority_processing: boolean;
    };
  };
}

interface PaymentData {
  id: string;
  amount_minor: number;
  currency: string;
  status: string;
  created_at: string;
  invoice_number?: string | null;
}

type AccountTab = "overview" | "files" | "usage" | "billing" | "settings";

function getInitials(name?: string | null, email?: string) {
  const source = (name || email || "U").trim();
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  return source.slice(0, 2).toUpperCase();
}

function AccountContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, isLoading: authLoading, googleEnabled, refreshUser, logout } = useAuth();

  const initialTab = (searchParams.get("tab") as AccountTab) || "overview";
  const [activeTab, setActiveTab] = useState<AccountTab>(
    ["overview", "files", "usage", "billing", "settings"].includes(initialTab)
      ? initialTab
      : "overview"
  );

  const [subscription, setSubscription] = useState<SubscriptionData | null>(null);
  const [payments, setPayments] = useState<PaymentData[]>([]);
  const [sessions, setSessions] = useState<SessionItem[]>([]);
  const [cancelling, setCancelling] = useState(false);

  // Settings forms
  const [displayName, setDisplayName] = useState("");
  const [savingProfile, setSavingProfile] = useState(false);
  const [resendingVerify, setResendingVerify] = useState(false);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [savingPassword, setSavingPassword] = useState(false);
  const [deletePassword, setDeletePassword] = useState("");
  const [deleteConfirm, setDeleteConfirm] = useState("");
  const [deletingAccount, setDeletingAccount] = useState(false);

  useEffect(() => {
    const tabParam = searchParams.get("tab") as AccountTab;
    if (tabParam && ["overview", "files", "usage", "billing", "settings"].includes(tabParam)) {
      setActiveTab(tabParam);
    }
  }, [searchParams]);

  const loadAccountExtras = useCallback(async () => {
    const [subRes, payRes, sessRes] = await Promise.all([
      fetch("/api/v1/billing/subscriptions/current", { credentials: "include" }).catch(() => null),
      fetch("/api/v1/billing/payments", { credentials: "include" }).catch(() => null),
      fetch("/api/v1/auth/sessions", { credentials: "include" }).catch(() => null),
    ]);
    if (subRes?.ok) setSubscription(await subRes.json().catch(() => null));
    if (payRes?.ok) {
      const p = await payRes.json().catch(() => []);
      if (Array.isArray(p)) setPayments(p);
    }
    if (sessRes?.ok) {
      const s = await sessRes.json().catch(() => []);
      if (Array.isArray(s)) setSessions(s);
    }
  }, []);

  useEffect(() => {
    if (!authLoading && !user) {
      router.push("/login");
      return;
    }
    if (user) {
      setDisplayName(user.name || "");
      loadAccountExtras();
    }
  }, [authLoading, user, router, loadAccountExtras]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      const res = await fetch("/api/v1/auth/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ name: displayName.trim() }),
      });
      if (!res.ok) throw new Error("Could not update profile.");
      await refreshUser();
      toast.success("Profile updated.");
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to save profile.");
    } finally {
      setSavingProfile(false);
    }
  };

  const handleResendVerification = async () => {
    setResendingVerify(true);
    try {
      const res = await fetch("/api/v1/auth/resend-verification", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({}),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.detail?.error?.message || "Could not send verification email.");
      }
      toast.success(data.message || "Verification email sent.");
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to resend email.");
    } finally {
      setResendingVerify(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingPassword(true);
    try {
      const res = await fetch("/api/v1/auth/change-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          current_password: user?.has_password ? currentPassword : null,
          new_password: newPassword,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.detail?.error?.message || "Could not update password.");
      }
      setCurrentPassword("");
      setNewPassword("");
      await refreshUser();
      await loadAccountExtras();
      toast.success(data.message || "Password updated.");
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Password update failed.");
    } finally {
      setSavingPassword(false);
    }
  };

  const handleRevokeSession = async (sessionId: string) => {
    try {
      const res = await fetch(`/api/v1/auth/sessions/${sessionId}`, {
        method: "DELETE",
        credentials: "include",
      });
      if (!res.ok) throw new Error("Failed to revoke session.");
      setSessions((prev) => prev.filter((s) => s.id !== sessionId));
      toast.success("Session signed out.");
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Could not revoke session.");
    }
  };

  const handleLogoutAll = async () => {
    if (!confirm("Sign out from all active devices including this one?")) return;
    try {
      await fetch("/api/v1/auth/logout-all", {
        method: "POST",
        credentials: "include",
      });
      toast.success("Signed out from all devices.");
      await refreshUser();
      router.push("/");
    } catch {
      toast.error("Failed to sign out from all devices.");
    }
  };

  const handleUnlinkGoogle = async () => {
    if (!confirm("Disconnect your Google account from PDFNext?")) return;
    try {
      const res = await fetch("/api/v1/auth/providers/google", {
        method: "DELETE",
        credentials: "include",
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.detail?.error?.message || "Could not disconnect Google account.");
      }
      await refreshUser();
      toast.success("Google account disconnected.");
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Disconnect failed.");
    }
  };

  const handleCancelSubscription = async () => {
    if (!confirm("Cancel your Pro subscription? You will retain access until the end of the billing period.")) {
      return;
    }
    setCancelling(true);
    try {
      const res = await fetch("/api/v1/billing/subscriptions/cancel", {
        method: "POST",
        credentials: "include",
      });
      if (res.ok) {
        setSubscription(await res.json());
        toast.success("Subscription scheduled to cancel at period end.");
      }
    } finally {
      setCancelling(false);
    }
  };

  const handleDeleteAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (deleteConfirm.trim().toUpperCase() !== "DELETE") {
      toast.error("Please type DELETE to confirm.");
      return;
    }
    setDeletingAccount(true);
    try {
      const res = await fetch("/api/v1/auth/account", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          password: user?.has_password ? deletePassword : null,
          confirmation: deleteConfirm.trim(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.detail?.error?.message || "Could not delete account.");
      }
      toast.success("Your account has been deleted.");
      await refreshUser();
      router.push("/");
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Account deletion failed.");
    } finally {
      setDeletingAccount(false);
    }
  };

  if (authLoading || !user) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <Loader2 className="size-6 animate-spin text-primary" />
      </div>
    );
  }

  const isPro = subscription?.status === "active";
  const isGoogleConnected = user.connected_providers?.includes("google");
  const tabs: Array<{ id: AccountTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: "overview", label: "Dashboard", icon: LayoutDashboard },
    { id: "files", label: "My Files", icon: FileText },
    { id: "usage", label: "Usage & Limits", icon: Gauge },
    { id: "billing", label: "Subscription & Billing", icon: CreditCard },
    { id: "settings", label: "Account Settings", icon: Settings },
  ];

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-border pb-6">
        <div className="flex items-center gap-3.5">
          {user.avatar_url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={user.avatar_url}
              alt={user.name || user.email}
              className="size-12 rounded-full object-cover border border-border"
              referrerPolicy="no-referrer"
            />
          ) : (
            <div className="flex size-12 items-center justify-center rounded-full bg-primary text-sm font-semibold text-primary-foreground">
              {getInitials(user.name, user.email)}
            </div>
          )}
          <div>
            <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">
              {user.name || "My Account"}
            </h1>
            <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground mt-0.5">
              <span>{user.email}</span>
              {user.email_verified ? (
                <Badge variant="outline" className="text-[10px] border-emerald-300 text-emerald-700 dark:text-emerald-400">
                  Verified
                </Badge>
              ) : (
                <Badge variant="outline" className="text-[10px] border-amber-300 text-amber-700 dark:text-amber-400">
                  Unverified
                </Badge>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => logout()} className="text-xs gap-1.5">
            <LogOut className="size-3.5" />
            Sign Out
          </Button>
        </div>
      </div>

      {/* Email verification banner */}
      {!user.email_verified && (
        <Alert className="border-amber-200 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/30">
          <AlertCircle className="size-4 text-amber-600 dark:text-amber-400" />
          <AlertDescription className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs text-amber-900 dark:text-amber-200">
            <span>Please verify your email address to secure your account.</span>
            <Button
              size="sm"
              variant="outline"
              onClick={handleResendVerification}
              disabled={resendingVerify}
              className="h-7 text-xs shrink-0"
            >
              {resendingVerify && <Loader2 className="mr-1.5 size-3 animate-spin" />}
              Resend verification email
            </Button>
          </AlertDescription>
        </Alert>
      )}

      {/* Tabs */}
      <div className="flex gap-1.5 overflow-x-auto pb-1 border-b border-border">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={cn(
                "inline-flex items-center gap-1.5 whitespace-nowrap rounded-t-lg px-3.5 py-2 text-xs font-medium transition-colors border-b-2 -mb-[1px]",
                active
                  ? "border-primary text-primary bg-primary/5"
                  : "border-transparent text-muted-foreground hover:text-foreground hover:bg-muted/50"
              )}
            >
              <Icon className="size-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Overview / Dashboard */}
      {activeTab === "overview" && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Account Overview</CardTitle>
              <CardDescription className="text-xs">Identity and security status</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-xs">
              <div className="flex justify-between py-1 border-b border-border/60">
                <span className="text-muted-foreground">Email</span>
                <span className="font-medium">{user.email}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-border/60">
                <span className="text-muted-foreground">Sign-in provider</span>
                <span className="capitalize font-medium">{user.auth_provider}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-border/60">
                <span className="text-muted-foreground">Member since</span>
                <span className="tabular-nums">{new Date(user.created_at).toLocaleDateString()}</span>
              </div>
              <div className="flex justify-between py-1">
                <span className="text-muted-foreground">Active sessions</span>
                <span className="tabular-nums font-medium">{sessions.length || 1}</span>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle className="text-base flex items-center gap-1.5">
                    <Zap className="size-4 text-primary" />
                    Current Plan
                  </CardTitle>
                  <CardDescription className="text-xs">Processing limits &amp; entitlements</CardDescription>
                </div>
                <Badge variant={isPro ? "default" : "secondary"}>
                  {isPro ? "Pro" : "Free"}
                </Badge>
              </div>
            </CardHeader>
            <CardContent className="space-y-2 text-xs text-muted-foreground">
              <p className="flex items-center gap-2">
                <CheckCircle2 className="size-3.5 text-emerald-500" />
                Max file size: <strong className="text-foreground tabular-nums">{isPro ? "200 MB" : "40 MB"}</strong>
              </p>
              <p className="flex items-center gap-2">
                <CheckCircle2 className="size-3.5 text-emerald-500" />
                Server retention: <strong className="text-foreground tabular-nums">{isPro ? "24 hours" : "60 minutes"}</strong>
              </p>
              <p className="flex items-center gap-2">
                <Shield className="size-3.5 text-primary" />
                Browser tools process locally with zero uploads
              </p>
            </CardContent>
            <CardFooter>
              {!isPro ? (
                <Button asChild size="sm" className="text-xs w-full">
                  <Link href="/pricing">Upgrade to Pro</Link>
                </Button>
              ) : (
                <Button variant="outline" size="sm" onClick={() => setActiveTab("billing")} className="text-xs w-full">
                  Manage Subscription
                </Button>
              )}
            </CardFooter>
          </Card>
        </div>
      )}

      {/* My Files */}
      {activeTab === "files" && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">My Files</CardTitle>
            <CardDescription className="text-xs">
              Browser tools process documents locally in your browser without storing copies on our servers. Temporary server files are automatically deleted after retention expires.
            </CardDescription>
          </CardHeader>
          <CardContent className="py-8 text-center space-y-3">
            <FileText className="mx-auto size-8 text-muted-foreground/60" />
            <p className="text-sm font-medium">No active server files</p>
            <p className="text-xs text-muted-foreground max-w-md mx-auto">
              Start any PDF tool to merge, split, compress, or convert documents. Guest jobs created right before signing in are linked automatically.
            </p>
            <Button asChild size="sm" className="text-xs">
              <Link href="/tools">Browse PDF Tools</Link>
            </Button>
          </CardContent>
        </Card>
      )}

      {/* Usage & Limits */}
      {activeTab === "usage" && (
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Usage &amp; Limits</CardTitle>
              <CardDescription className="text-xs">Your current plan limits across browser and server engines</CardDescription>
            </CardHeader>
            <CardContent className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
              <div className="rounded-lg border border-border p-4 space-y-1">
                <span className="text-muted-foreground">Max Server Upload</span>
                <p className="text-xl font-semibold tabular-nums">{isPro ? "200 MB" : "40 MB"}</p>
              </div>
              <div className="rounded-lg border border-border p-4 space-y-1">
                <span className="text-muted-foreground">Temporary Retention</span>
                <p className="text-xl font-semibold tabular-nums">{isPro ? "24 hrs" : "60 min"}</p>
              </div>
              <div className="rounded-lg border border-border p-4 space-y-1">
                <span className="text-muted-foreground">Priority Processing</span>
                <p className="text-xl font-semibold">{isPro ? "Enabled" : "Standard"}</p>
              </div>
            </CardContent>
          </Card>
          <AccountUsageSection isPro={isPro} />
        </div>
      )}

      {/* Subscription & Billing */}
      {activeTab === "billing" && (
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle className="text-base">Subscription Status</CardTitle>
                  <CardDescription className="text-xs">Managed securely via Razorpay</CardDescription>
                </div>
                <Badge variant={isPro ? "default" : "secondary"}>
                  {isPro ? "Pro Active" : "Free Plan"}
                </Badge>
              </div>
            </CardHeader>
            <CardContent className="text-xs space-y-2">
              {isPro && subscription ? (
                <>
                  <p>Plan: <strong>{subscription.plan.name}</strong></p>
                  {subscription.current_period_end && (
                    <p className="text-muted-foreground">
                      {subscription.cancel_at_period_end ? "Ends on" : "Renews on"}:{" "}
                      {new Date(subscription.current_period_end).toLocaleDateString()}
                    </p>
                  )}
                </>
              ) : (
                <p className="text-muted-foreground">You are currently on the Free plan.</p>
              )}
            </CardContent>
            <CardFooter className="gap-2">
              {!isPro ? (
                <Button asChild size="sm" className="text-xs">
                  <Link href="/pricing">View Plans &amp; Upgrade</Link>
                </Button>
              ) : (
                !subscription?.cancel_at_period_end && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={handleCancelSubscription}
                    disabled={cancelling}
                    className="text-xs text-rose-600"
                  >
                    {cancelling && <Loader2 className="mr-1.5 size-3 animate-spin" />}
                    Cancel Subscription
                  </Button>
                )
              )}
            </CardFooter>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Payment History</CardTitle>
            </CardHeader>
            <CardContent>
              {payments.length === 0 ? (
                <p className="text-xs text-muted-foreground py-4">No payments recorded yet.</p>
              ) : (
                <div className="divide-y divide-border text-xs">
                  {payments.map((p) => (
                    <div key={p.id} className="flex items-center justify-between py-2.5">
                      <div>
                        <p className="font-medium tabular-nums">
                          {formatCurrency(p.amount_minor, p.currency)}
                        </p>
                        <p className="text-[11px] text-muted-foreground">
                          {new Date(p.created_at).toLocaleDateString()}
                        </p>
                      </div>
                      <Badge variant="outline" className="capitalize">{p.status}</Badge>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* Account Settings */}
      {activeTab === "settings" && (
        <div className="space-y-6">
          {/* Profile */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Profile Information</CardTitle>
              <CardDescription className="text-xs">Update your display name and review email verification status</CardDescription>
            </CardHeader>
            <form onSubmit={handleSaveProfile}>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="settings-name" className="text-xs">Full name</Label>
                    <Input
                      id="settings-name"
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      className="h-9 text-xs"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs">Email address</Label>
                    <div className="flex items-center gap-2">
                      <Input value={user.email} disabled className="h-9 text-xs bg-muted/50" />
                      {user.email_verified ? (
                        <MailCheck className="size-4 text-emerald-600 shrink-0" />
                      ) : (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={handleResendVerification}
                          disabled={resendingVerify}
                          className="h-9 text-xs shrink-0"
                        >
                          Verify
                        </Button>
                      )}
                    </div>
                  </div>
                </div>
              </CardContent>
              <CardFooter>
                <Button type="submit" size="sm" disabled={savingProfile} className="text-xs">
                  {savingProfile && <Loader2 className="mr-1.5 size-3.5 animate-spin" />}
                  Save Profile
                </Button>
              </CardFooter>
            </form>
          </Card>

          {/* Change / Set Password */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2">
                <KeyRound className="size-4 text-primary" />
                {user.has_password ? "Change Password" : "Set a Password"}
              </CardTitle>
              <CardDescription className="text-xs">
                {user.has_password
                  ? "Updating your password will sign out your other devices."
                  : "Add a password so you can sign in with email as well as Google."}
              </CardDescription>
            </CardHeader>
            <form onSubmit={handleChangePassword}>
              <CardContent className="space-y-3.5 max-w-md">
                {user.has_password && (
                  <div className="space-y-1.5">
                    <Label htmlFor="current-pw" className="text-xs">Current password</Label>
                    <Input
                      id="current-pw"
                      type="password"
                      value={currentPassword}
                      onChange={(e) => setCurrentPassword(e.target.value)}
                      required
                      className="h-9 text-xs"
                    />
                  </div>
                )}
                <div className="space-y-1.5">
                  <Label htmlFor="new-settings-pw" className="text-xs">New password</Label>
                  <Input
                    id="new-settings-pw"
                    type="password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    required
                    minLength={8}
                    className="h-9 text-xs"
                  />
                  <PasswordStrength password={newPassword} />
                </div>
              </CardContent>
              <CardFooter>
                <Button type="submit" size="sm" disabled={savingPassword} className="text-xs">
                  {savingPassword && <Loader2 className="mr-1.5 size-3.5 animate-spin" />}
                  {user.has_password ? "Update Password" : "Set Password"}
                </Button>
              </CardFooter>
            </form>
          </Card>

          {/* Connected Google Account */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Connected Accounts</CardTitle>
              <CardDescription className="text-xs">
                Manage third-party sign-in methods. Google Drive access is always requested separately.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="flex items-center justify-between rounded-lg border border-border p-3.5">
                <div className="flex items-center gap-3">
                  <GoogleLogo className="size-5" />
                  <div>
                    <p className="text-xs font-medium">Google</p>
                    <p className="text-[11px] text-muted-foreground">
                      {isGoogleConnected ? "Connected" : "Not connected"}
                    </p>
                  </div>
                </div>
                {isGoogleConnected ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleUnlinkGoogle}
                    className="text-xs gap-1.5"
                  >
                    <Unlink className="size-3.5" />
                    Disconnect
                  </Button>
                ) : (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      if (!googleEnabled) {
                        toast.error("Google OAuth is not configured in this environment.");
                        return;
                      }
                      window.location.href = "/api/v1/auth/google/start?mode=link&return_to=%2Faccount%3Ftab%3Dsettings";
                    }}
                    className="text-xs"
                  >
                    Connect Google
                  </Button>
                )}
              </div>
            </CardContent>
          </Card>

          {/* Active Sessions */}
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle className="text-base flex items-center gap-2">
                  <MonitorSmartphone className="size-4 text-primary" />
                  Active Sessions
                </CardTitle>
                <CardDescription className="text-xs">Devices currently signed in to your account</CardDescription>
              </div>
              <Button variant="outline" size="sm" onClick={handleLogoutAll} className="text-xs">
                Sign out all devices
              </Button>
            </CardHeader>
            <CardContent className="space-y-2">
              {sessions.length === 0 ? (
                <p className="text-xs text-muted-foreground">No session details available.</p>
              ) : (
                sessions.map((s) => (
                  <div
                    key={s.id}
                    className="flex items-center justify-between rounded-lg border border-border p-3 text-xs"
                  >
                    <div>
                      <p className="font-medium flex items-center gap-2">
                        {s.device_label || "Browser session"}
                        {s.is_current && <Badge variant="secondary" className="text-[10px]">Current</Badge>}
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        Signed in {new Date(s.created_at).toLocaleString()}
                      </p>
                    </div>
                    {!s.is_current && (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => handleRevokeSession(s.id)}
                        className="text-xs text-rose-600"
                      >
                        Revoke
                      </Button>
                    )}
                  </div>
                ))
              )}
            </CardContent>
          </Card>

          {/* Danger Zone: Account Deletion */}
          <EmailPreferencesSection />

          <Card className="border-rose-200 dark:border-rose-900/60">
            <CardHeader>
              <CardTitle className="text-base text-rose-600 dark:text-rose-400 flex items-center gap-2">
                <Trash2 className="size-4" />
                Delete Account
              </CardTitle>
              <CardDescription className="text-xs">
                Permanently remove your profile, sign-in methods, and active sessions. This action cannot be undone.
              </CardDescription>
            </CardHeader>
            <form onSubmit={handleDeleteAccount}>
              <CardContent className="space-y-3 max-w-md">
                {user.has_password && (
                  <div className="space-y-1.5">
                    <Label htmlFor="del-pw" className="text-xs">Current password</Label>
                    <Input
                      id="del-pw"
                      type="password"
                      value={deletePassword}
                      onChange={(e) => setDeletePassword(e.target.value)}
                      required
                      className="h-9 text-xs"
                    />
                  </div>
                )}
                <div className="space-y-1.5">
                  <Label htmlFor="del-confirm" className="text-xs">
                    Type <strong>DELETE</strong> to confirm
                  </Label>
                  <Input
                    id="del-confirm"
                    value={deleteConfirm}
                    onChange={(e) => setDeleteConfirm(e.target.value)}
                    placeholder="DELETE"
                    required
                    className="h-9 text-xs"
                  />
                </div>
              </CardContent>
              <CardFooter>
                <Button
                  type="submit"
                  variant="destructive"
                  size="sm"
                  disabled={deletingAccount || deleteConfirm.trim().toUpperCase() !== "DELETE"}
                  className="text-xs"
                >
                  {deletingAccount && <Loader2 className="mr-1.5 size-3.5 animate-spin" />}
                  Permanently Delete Account
                </Button>
              </CardFooter>
            </form>
          </Card>
        </div>
      )}
    </div>
  );
}

export default function AccountPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[50vh] items-center justify-center">
          <Loader2 className="size-6 animate-spin text-primary" />
        </div>
      }
    >
      <AccountContent />
    </Suspense>
  );
}
