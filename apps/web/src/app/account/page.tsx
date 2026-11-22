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
          <h1 className="text-3xl font-bold tracking-tight">Account Overview</h1>
          <p className="text-muted-foreground">Manage your profile, preferences, and subscriptions</p>
        </div>
        <Button variant="outline" onClick={handleLogout} disabled={loggingOut}>
          {loggingOut ? <Loader2 className="mr-2 size-4 animate-spin" /> : <LogOut className="mr-2 size-4" />}
          Sign Out
        </Button>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-lg flex items-center gap-2">
              <User className="size-5 text-primary" /> Profile Details
            </CardTitle>
            <CardDescription>Your personal account credentials</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 text-sm">
            <div>
              <span className="text-muted-foreground block text-xs font-semibold uppercase">Name</span>
              <span className="font-medium">{user.name || "Not set"}</span>
            </div>
            <div>
              <span className="text-muted-foreground block text-xs font-semibold uppercase">Email</span>
              <span className="font-medium">{user.email}</span>
            </div>
            <div>
              <span className="text-muted-foreground block text-xs font-semibold uppercase">Account Role</span>
              <Badge variant="outline" className="capitalize mt-0.5">{user.role}</Badge>
            </div>
            <div>
              <span className="text-muted-foreground block text-xs font-semibold uppercase">Member Since</span>
              <span>{new Date(user.created_at).toLocaleDateString()}</span>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-lg flex items-center gap-2">
              {isPro ? (
                <Zap className="size-5 text-primary fill-primary/20" />
              ) : (
                <Shield className="size-5 text-success" />
              )}
              Subscription & Plan
            </CardTitle>
            <CardDescription>Current tier and active entitlements</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 text-sm">
            <div className="flex items-center justify-between p-3 rounded-lg border bg-muted/30">
              <div>
                <p className="font-semibold text-foreground">
                  {isPro ? subscription.plan.name : "Free Tier"}
                </p>
                <p className="text-xs text-muted-foreground">
                  {isPro
                    ? `₹${subscription.plan.amount_minor / 100} / month`
                    : "Standard browser & server tool limits"}
                </p>
              </div>
              <Badge variant={isPro ? "default" : "secondary"} className="capitalize">
                {isPro ? (subscription.cancel_at_period_end ? "Cancelling" : "Active") : "Free"}
              </Badge>
            </div>

            <div className="space-y-1.5 text-xs text-muted-foreground">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="size-4 text-success" />
                <span>
                  Max file size: <strong>{isPro ? "200 MB" : "40 MB"}</strong>
                </span>
              </div>
              <div className="flex items-center gap-2">
                <CheckCircle2 className="size-4 text-success" />
                <span>
                  Server file retention: <strong>{isPro ? "24 hours" : "60 minutes"}</strong>
                </span>
              </div>
              <div className="flex items-center gap-2">
                <CheckCircle2 className="size-4 text-success" />
                <span>
                  Worker queue: <strong>{isPro ? "Priority high-speed" : "Standard"}</strong>
                </span>
              </div>
            </div>

            {isPro && subscription.current_period_end && (
              <p className="text-xs text-muted-foreground">
                Current period ends: {new Date(subscription.current_period_end).toLocaleDateString()}
              </p>
            )}
          </CardContent>
          <CardFooter>
            {isPro ? (
              !subscription.cancel_at_period_end && (
                <Button
                  variant="outline"
                  className="w-full text-destructive hover:bg-destructive/10"
                  onClick={handleCancelSubscription}
                  disabled={cancelling}
                >
                  {cancelling && <Loader2 className="mr-2 size-4 animate-spin" />}
                  Cancel Subscription
                </Button>
              )
            ) : (
              <Button className="w-full" variant="default" asChild>
                <Link href="/pricing">Upgrade to Pro</Link>
              </Button>
            )}
          </CardFooter>
        </Card>
      </div>

      {payments.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-lg flex items-center gap-2">
              <FileText className="size-5 text-muted-foreground" /> Payment History
            </CardTitle>
            <CardDescription>Recent transactions and subscription payments</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="divide-y text-sm">
              {payments.map((p) => (
                <div key={p.id} className="py-2.5 flex items-center justify-between">
                  <div>
                    <p className="font-medium text-foreground">
                      ₹{p.amount_minor / 100} {p.currency}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {new Date(p.created_at).toLocaleDateString()}
                    </p>
                  </div>
                  <Badge variant={p.status === "captured" ? "outline" : "destructive"} className="capitalize">
                    {p.status}
                  </Badge>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
