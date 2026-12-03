"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Check, Zap, Shield, ArrowRight, Loader2, AlertCircle } from "lucide-react";

export default function PricingPage() {
  const router = useRouter();
  const [isAuthenticated, setIsAuthenticated] = useState<boolean | null>(null);
  const [subscribing, setSubscribing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activePlanCode, setActivePlanCode] = useState<string | null>(null);

  useEffect(() => {
    // Check if user is logged in and whether they have an active subscription
    fetch("/api/v1/auth/me", { credentials: "include" })
      .then((res) => {
        if (res.ok) {
          setIsAuthenticated(true);
          // Check current subscription
          fetch("/api/v1/billing/subscriptions/current", { credentials: "include" })
            .then((sRes) => sRes.json())
            .then((data) => {
              if (data && data.plan) {
                setActivePlanCode(data.plan.code);
              }
            })
            .catch(() => {});
        } else {
          setIsAuthenticated(false);
        }
      })
      .catch(() => setIsAuthenticated(false));
  }, []);

  const handleSubscribe = async () => {
    if (!isAuthenticated) {
      router.push("/register?redirect=/pricing");
      return;
    }

    setSubscribing(true);
    setError(null);

    try {
      const res = await fetch("/api/v1/billing/subscriptions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ plan_code: "pro_monthly" }),
      });

      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.detail?.error?.message || "Failed to initialize subscription checkout.");
      }

      const data = await res.json();

      // If Razorpay SDK is loaded on window, open standard modal
      if (typeof window !== "undefined" && (window as any).Razorpay) {
        const rzp = new (window as any).Razorpay({
          key: data.key_id,
          subscription_id: data.provider_subscription_id,
          name: "PDFNext Pro",
          description: "Monthly Pro Subscription",
          handler: function () {
            router.push("/account?subscribed=true");
            router.refresh();
          },
          theme: { color: "#2563eb" },
        });
        rzp.open();
      } else {
        // Fallback / Sandbox confirmation
        router.push("/account?status=pending_payment");
      }
    } catch (err: any) {
      setError(err.message || "An error occurred while creating subscription.");
    } finally {
      setSubscribing(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16 space-y-12">
      <div className="text-center space-y-3 max-w-xl mx-auto">
        <Badge variant="mono" className="mx-auto">
          Simple Pricing
        </Badge>
        <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 dark:text-white">
          Plans for individuals and teams
        </h1>
        <p className="text-xs sm:text-sm text-slate-600 dark:text-on-surface-variant leading-relaxed">
          Use all basic PDF tools for free without an account. Upgrade for larger file limits, batch processing, and priority servers.
        </p>
      </div>

      {error && (
        <Alert variant="destructive" className="max-w-md mx-auto">
          <AlertCircle className="size-4" />
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      <div className="grid md:grid-cols-2 gap-8 items-stretch max-w-4xl mx-auto">
        {/* Free Plan */}
        <Card className="flex flex-col justify-between border border-border/80 shadow-xs">
          <div>
            <CardHeader className="space-y-1">
              <CardTitle className="text-lg font-semibold text-foreground">Free</CardTitle>
              <CardDescription className="text-xs">Standard tools for everyday document workflows</CardDescription>
              <div className="pt-4 flex items-baseline">
                <span className="text-3xl font-semibold tabular-nums text-foreground">â‚¹0</span>
                <span className="text-xs text-muted-foreground ml-1.5">forever</span>
              </div>
            </CardHeader>
            <CardContent className="space-y-4 text-xs">
              <p className="font-medium text-muted-foreground">Included features:</p>
              <ul className="space-y-2.5">
                <li className="flex items-center gap-2.5">
                  <Check className="size-3.5 text-success flex-shrink-0" />
                  <span><strong>Zero-upload</strong> browser tools (Merge, Split, Rotate, Edit)</span>
                </li>
                <li className="flex items-center gap-2.5">
                  <Check className="size-3.5 text-success flex-shrink-0" />
                  <span>Up to <strong>40 MB</strong> per file for server compression</span>
                </li>
                <li className="flex items-center gap-2.5">
                  <Check className="size-3.5 text-success flex-shrink-0" />
                  <span>Password protection & unlock tools</span>
                </li>
                <li className="flex items-center gap-2.5">
                  <Check className="size-3.5 text-success flex-shrink-0" />
                  <span>No registration required for basic tools</span>
                </li>
                <li className="flex items-center gap-2.5">
                  <Check className="size-3.5 text-success flex-shrink-0" />
                  <span>60-minute automatic file cleanup</span>
                </li>
              </ul>
            </CardContent>
          </div>
          <CardFooter className="pt-6">
            <Button variant="outline" className="w-full h-10 text-xs font-semibold" asChild>
              <Link href="/#tools-explorer">Start processing free</Link>
            </Button>
          </CardFooter>
        </Card>

        {/* Pro Plan */}
        <Card className="flex flex-col justify-between border-2 border-blue-600/70 dark:border-blue-500/50 shadow-glow-blue relative">
          <div className="absolute -top-3 right-6">
            <span className="bg-blue-600 text-white font-mono font-semibold text-[11px] px-3 py-1 rounded-full shadow-sm">
              Recommended
            </span>
          </div>
          <div>
            <CardHeader className="space-y-1">
              <CardTitle className="text-lg font-semibold text-foreground">
                Pro monthly
              </CardTitle>
              <CardDescription className="text-xs">Expanded limits for heavy document workflows</CardDescription>
              <div className="pt-4 flex items-baseline">
                <span className="text-3xl font-semibold tabular-nums text-foreground">â‚¹499</span>
                <span className="text-xs text-muted-foreground ml-1.5">/ month</span>
              </div>
            </CardHeader>
            <CardContent className="space-y-4 text-xs">
              <p className="font-medium text-muted-foreground">Everything in Free, plus:</p>
              <ul className="space-y-2.5">
                <li className="flex items-center gap-2.5">
                  <Check className="size-3.5 text-primary flex-shrink-0" />
                  <span>Up to <strong>200 MB</strong> per document</span>
                </li>
                <li className="flex items-center gap-2.5">
                  <Check className="size-3.5 text-primary flex-shrink-0" />
                  <span><strong>Batch processing</strong> up to 10 files simultaneously</span>
                </li>
                <li className="flex items-center gap-2.5">
                  <Check className="size-3.5 text-primary flex-shrink-0" />
                  <span><strong>Priority worker queue</strong></span>
                </li>
                <li className="flex items-center gap-2.5">
                  <Check className="size-3.5 text-primary flex-shrink-0" />
                  <span>Extended <strong>24-hour retention</strong> for processed documents</span>
                </li>
                <li className="flex items-center gap-2.5">
                  <Check className="size-3.5 text-primary flex-shrink-0" />
                  <span>Unlimited concurrent server jobs</span>
                </li>
                <li className="flex items-center gap-2.5">
                  <Check className="size-3.5 text-primary flex-shrink-0" />
                  <span>Cancel anytime with 1-click</span>
                </li>
              </ul>
            </CardContent>
          </div>
          <CardFooter className="pt-6">
            {activePlanCode === "pro_monthly" ? (
              <Button variant="secondary" className="w-full h-9 text-xs" asChild>
                <Link href="/account">Manage current plan</Link>
              </Button>
            ) : (
              <Button
                variant="default"
                className="w-full h-9 text-xs font-medium"
                onClick={handleSubscribe}
                disabled={subscribing}
              >
                {subscribing && <Loader2 className="mr-2 size-3.5 animate-spin" />}
                {isAuthenticated ? "Upgrade to Pro" : "Sign up & upgrade"}
                <ArrowRight className="size-3.5 ml-1.5" />
              </Button>
            )}
          </CardFooter>
        </Card>
      </div>

      {/* FAQ */}
      <div className="pt-8 max-w-3xl mx-auto space-y-6">
        <h2 className="text-xl font-semibold text-center tracking-tight text-foreground">Frequently asked questions</h2>
        <div className="grid gap-4 sm:grid-cols-2 text-xs">
          <div className="p-4 rounded-xl border border-border/80 bg-card">
            <h3 className="font-semibold text-foreground mb-1">Do I need an account for basic tools?</h3>
            <p className="text-muted-foreground leading-relaxed">No. Merge, split, rotate, watermark, and all browser tools work immediately without registering.</p>
          </div>
          <div className="p-4 rounded-xl border border-border/80 bg-card">
            <h3 className="font-semibold text-foreground mb-1">What payment methods do you accept?</h3>
            <p className="text-muted-foreground leading-relaxed">We accept UPI, Credit/Debit cards, Net Banking, and Wallets securely via Razorpay.</p>
          </div>
          <div className="p-4 rounded-xl border border-border/80 bg-card">
            <h3 className="font-semibold text-foreground mb-1">Can I cancel my subscription anytime?</h3>
            <p className="text-muted-foreground leading-relaxed">Yes. You can cancel with a single click from your Account dashboard at any time.</p>
          </div>
          <div className="p-4 rounded-xl border border-border/80 bg-card">
            <h3 className="font-semibold text-foreground mb-1">Are my files kept secure?</h3>
            <p className="text-muted-foreground leading-relaxed">Yes. Browser tools execute locally on your machine. Server files are stored in private directories and deleted within 60 minutes.</p>
          </div>
        </div>
      </div>
    </div>
  );
}
