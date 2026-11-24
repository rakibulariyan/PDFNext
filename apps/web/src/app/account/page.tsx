"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Loader2, User, Shield, LogOut, CheckCircle2, Zap, XCircle, FileText } from "lucide-react";

interface UserProfile {
  id: string;
  email: string;
  name?: string | null;
  role: string;
  status: string;
  created_at: string;
}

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

export default function AccountPage() {
  const router = useRouter();
  const [user, setUser] = useState<UserProfile | null>(null);
  const [subscription, setSubscription] = useState<SubscriptionData | null>(null);
  const [payments, setPayments] = useState<PaymentData[]>([]);
  const [loading, setLoading] = useState(true);
  const [loggingOut, setLoggingOut] = useState(false);
  const [cancelling, setCancelling] = useState(false);

  useEffect(() => {
    fetch("/api/v1/auth/me", { credentials: "include" })
      .then(async (res) => {
        if (!res.ok) {
          router.push("/login");
          return;
        }
        const data = await res.json();
        setUser(data);

        // Fetch subscription and payments
        fetch("/api/v1/billing/subscriptions/current", { credentials: "include" })
          .then((sRes) => sRes.ok ? sRes.json() : null)
          .then((subData) => {
            if (subData) setSubscription(subData);
          })
          .catch(() => {});

        fetch("/api/v1/billing/payments", { credentials: "include" })
          .then((pRes) => pRes.ok ? pRes.json() : [])
          .then((pData) => {
            if (Array.isArray(pData)) setPayments(pData);
          })
          .catch(() => {});
      })
      .catch(() => {
        router.push("/login");
      })
      .finally(() => {
        setLoading(false);
      });
  }, [router]);

  const handleLogout = async () => {
    setLoggingOut(true);
    try {
      await fetch("/api/v1/auth/logout", {
        method: "POST",
        credentials: "include",
      });
      router.push("/");
      router.refresh();
    } catch {
      router.push("/");
    } finally {
      setLoggingOut(false);
    }
  };

  const handleCancelSubscription = async () => {
    if (!confirm("Are you sure you want to cancel your Pro subscription? You will retain access until the end of the billing period.")) {
      return;
    }

    setCancelling(true);
    try {
      const res = await fetch("/api/v1/billing/subscriptions/cancel", {
        method: "POST",
        credentials: "include",
      });
      if (res.ok) {
        const updated = await res.json();
        setSubscription(updated);
      }
    } catch {
      // Ignored
    } finally {
      setCancelling(false);
    }
  };

  if (loading) {
    return (
      <div className="container flex min-h-[calc(100vh-14rem)] items-center justify-center py-12">
        <Loader2 className="size-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!user) {
    return null;
  }

  const isPro = subscription && subscription.status === "active";

  return (
    <div className="container max-w-4xl py-10 space-y-8">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">Account overview</h1>
          <p className="text-xs text-muted-foreground mt-0.5">Manage your profile, preferences, and subscriptions</p>
        </div>
        <Button variant="outline" size="sm" className="h-8 text-xs" onClick={handleLogout} disabled={loggingOut}>
          {loggingOut ? <Loader2 className="mr-2 size-3.5 animate-spin" /> : <LogOut className="mr-2 size-3.5" />}
          Sign out
        </Button>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        <Card className="border border-border/80 shadow-xs">
          <CardHeader className="pb-3">
            <CardTitle className="text-base font-semibold flex items-center gap-2">
              <User className="size-4 text-primary" /> Profile details
            </CardTitle>
            <CardDescription className="text-xs">Your personal account credentials</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 text-xs">
            <div>
              <span className="text-muted-foreground block text-[11px] font-medium">Name</span>
              <span className="font-medium text-foreground">{user.name || "Not set"}</span>
            </div>
            <div>
              <span className="text-muted-foreground block text-[11px] font-medium">Email address</span>
              <span className="font-medium text-foreground">{user.email}</span>
            </div>
            <div>
              <span className="text-muted-foreground block text-[11px] font-medium">Account role</span>
              <span className="inline-block px-2 py-0.5 mt-0.5 text-[11px] font-medium rounded bg-secondary text-foreground capitalize">
                {user.role}
              </span>
            </div>
            <div>
              <span className="text-muted-foreground block text-[11px] font-medium">Member since</span>
              <span className="tabular-nums text-foreground">{new Date(user.created_at).toLocaleDateString()}</span>
            </div>
          </CardContent>
        </Card>

        <Card className="border border-border/80 shadow-xs">
          <CardHeader className="pb-3">
            <CardTitle className="text-base font-semibold flex items-center gap-2">
              {isPro ? (
                <Zap className="size-4 text-primary" />
              ) : (
                <Shield className="size-4 text-success" />
              )}
              Subscription & plan
            </CardTitle>
            <CardDescription className="text-xs">Current tier and active entitlements</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 text-xs">
            <div className="flex items-center justify-between p-3 rounded-lg border border-border/70 bg-secondary/30">
              <div>
                <p className="font-semibold text-foreground">
                  {isPro ? subscription.plan.name : "Free tier"}
                </p>
                <p className="text-[11px] text-muted-foreground tabular-nums">
                  {isPro
                    ? `₹${subscription.plan.amount_minor / 100} / month`
                    : "Standard browser & server tool limits"}
                </p>
              </div>
              <span className="px-2 py-0.5 rounded text-[11px] font-medium capitalize bg-secondary text-foreground">
                {isPro ? (subscription.cancel_at_period_end ? "Cancelling" : "Active") : "Free"}
              </span>
            </div>

            <div className="space-y-1.5 text-xs text-muted-foreground">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="size-3.5 text-success" />
                <span>
                  Max file size: <strong className="text-foreground">{isPro ? "200 MB" : "40 MB"}</strong>
                </span>
              </div>
              <div className="flex items-center gap-2">
                <CheckCircle2 className="size-3.5 text-success" />
                <span>
                  Server file retention: <strong className="text-foreground">{isPro ? "24 hours" : "60 minutes"}</strong>
                </span>
              </div>
              <div className="flex items-center gap-2">
                <CheckCircle2 className="size-3.5 text-success" />
                <span>
                  Worker queue: <strong className="text-foreground">{isPro ? "Priority high-speed" : "Standard"}</strong>
                </span>
              </div>
            </div>

            {isPro && subscription.current_period_end && (
              <p className="text-[11px] text-muted-foreground tabular-nums">
                Current period ends: {new Date(subscription.current_period_end).toLocaleDateString()}
              </p>
            )}
          </CardContent>
          <CardFooter>
            {isPro ? (
              !subscription.cancel_at_period_end && (
                <Button
                  variant="outline"
                  size="sm"
                  className="w-full h-8 text-xs text-destructive hover:bg-destructive/10"
                  onClick={handleCancelSubscription}
                  disabled={cancelling}
                >
                  {cancelling && <Loader2 className="mr-2 size-3.5 animate-spin" />}
                  Cancel subscription
                </Button>
              )
            ) : (
              <Button className="w-full h-8 text-xs font-medium" variant="default" asChild>
                <Link href="/pricing">Upgrade to Pro</Link>
              </Button>
            )}
          </CardFooter>
        </Card>
      </div>

      {payments.length > 0 && (
        <Card className="border border-border/80 shadow-xs">
          <CardHeader className="pb-3">
            <CardTitle className="text-base font-semibold flex items-center gap-2">
              <FileText className="size-4 text-muted-foreground" /> Payment history
            </CardTitle>
            <CardDescription className="text-xs">Recent transactions and subscription payments</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="divide-y text-xs">
              {payments.map((p) => (
                <div key={p.id} className="py-2.5 flex items-center justify-between">
                  <div>
                    <p className="font-medium text-foreground tabular-nums">
                      ₹{p.amount_minor / 100} {p.currency}
                    </p>
                    <p className="text-[11px] text-muted-foreground tabular-nums">
                      {new Date(p.created_at).toLocaleDateString()}
                    </p>
                  </div>
                  <span className="px-2 py-0.5 rounded text-[10px] font-medium capitalize bg-secondary text-foreground">
                    {p.status}
                  </span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
