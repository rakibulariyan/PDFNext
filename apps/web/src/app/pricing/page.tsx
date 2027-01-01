"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Check, Loader2, AlertCircle, Shield, Tag, X } from "lucide-react";
import { formatCurrency, cn } from "@/lib/utils";
import { openRazorpayCheckout } from "@/lib/razorpay-checkout";
import { trackEvent } from "@/lib/analytics";
import { useAuth } from "@/components/auth/AuthContext";

interface PlanItem {
  id: string;
  code: string;
  name: string;
  description?: string | null;
  amount_minor: number;
  monthly_price_minor?: number | null;
  quarterly_price_minor?: number | null;
  annual_price_minor?: number | null;
  currency: string;
  billing_interval: string;
  entitlements: Record<string, unknown>;
  features?: string[] | null;
  trial_days?: number;
  sort_order?: number;
  is_recommended?: boolean;
}

interface ValidatedCoupon {
  code: string;
  name: string;
  original_minor: number;
  discount_minor: number;
  final_minor: number;
  currency: string;
}

type IntervalOption = "month" | "year";

export default function PricingPage() {
  const router = useRouter();
  const { user, isAuthenticated, openAuthModal } = useAuth();
  const [plans, setPlans] = useState<PlanItem[]>([]);
  const [loadingPlans, setLoadingPlans] = useState(true);
  const [interval, setInterval] = useState<IntervalOption>("month");
  const [isSubscribing, setIsSubscribing] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Coupon state
  const [couponCode, setCouponCode] = useState("");
  const [validatingCoupon, setValidatingCoupon] = useState(false);
  const [appliedCoupon, setAppliedCoupon] = useState<ValidatedCoupon | null>(null);
  const [taxInfo, setTaxInfo] = useState<{ tax_rate_bps: number; tax_label: string } | null>(null);
  const [activePromo, setActivePromo] = useState<{ headline: string; discount_label?: string | null; coupon_code?: string | null } | null>(null);

  useEffect(() => {
    trackEvent("pricing_viewed");
    fetch("/api/v1/plans")
      .then((res) => (res.ok ? res.json() : []))
      .then((data) => {
        if (Array.isArray(data)) setPlans(data);
      })
      .catch(() => setError("Unable to load pricing plans right now."))
      .finally(() => setLoadingPlans(false));

    fetch("/api/v1/billing/tax-preview")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data && typeof data.tax_rate_bps === "number") setTaxInfo(data);
      })
      .catch(() => {});

    fetch("/api/v1/marketing/active?page_path=/pricing", { credentials: "include" })
      .then((res) => (res.ok ? res.json() : []))
      .then((list) => {
        if (Array.isArray(list) && list.length > 0) {
          const promo = list.find((c: { auto_apply_discount?: boolean; discount_label?: string }) => c.auto_apply_discount || c.discount_label);
          if (promo) setActivePromo(promo);
        }
      })
      .catch(() => {});

    // Pre-fill first claimed coupon if any
    fetch("/api/v1/coupons/claimed", { credentials: "include" })
      .then((res) => (res.ok ? res.json() : []))
      .then((claims) => {
        if (Array.isArray(claims) && claims.length > 0 && claims[0]?.code) {
          setCouponCode(claims[0].code);
        }
      })
      .catch(() => {});
  }, []);

  const paidPlan = plans.find((p) => p.amount_minor > 0);
  const hasAnnualOption = Boolean(paidPlan?.annual_price_minor && paidPlan.annual_price_minor > 0);

  const getPriceMinor = (plan: PlanItem, targetInterval: IntervalOption): number => {
    if (plan.amount_minor === 0) return 0;
    if (targetInterval === "year" && plan.annual_price_minor != null) {
      return plan.annual_price_minor;
    }
    return plan.monthly_price_minor ?? plan.amount_minor;
  };

  const computeAnnualSavingsPct = (plan: PlanItem): number => {
    const monthly = plan.monthly_price_minor ?? plan.amount_minor;
    const annual = plan.annual_price_minor;
    if (!monthly || !annual || annual >= monthly * 12) return 0;
    return Math.round(((monthly * 12 - annual) / (monthly * 12)) * 100);
  };

  const handleApplyCoupon = async () => {
    if (!couponCode.trim() || !paidPlan) return;
    setValidatingCoupon(true);
    setError(null);
    try {
      const res = await fetch("/api/v1/coupons/validate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          code: couponCode.trim(),
          plan_code: paidPlan.code,
          billing_interval: interval,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setAppliedCoupon(null);
        throw new Error(data.detail?.error?.message || "Invalid coupon code.");
      }
      setAppliedCoupon(data);
      trackEvent("coupon_applied", { coupon_code: data.code });
      toast.success(`Coupon ${data.code} applied!`);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Could not validate coupon.");
    } finally {
      setValidatingCoupon(false);
    }
  };

  const handleSubscribe = async (planCode: string) => {
    if (!isAuthenticated) {
      openAuthModal("signin");
      return;
    }
    setError(null);
    setIsSubscribing(planCode);
    trackEvent("begin_checkout", { plan_code: planCode, billing_interval: interval });
    try {
      const res = await fetch("/api/v1/billing/subscriptions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          plan_code: planCode,
          billing_interval: interval,
          coupon_code: appliedCoupon?.code || undefined,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.detail?.error?.message || "Could not initialize subscription checkout.");
      }
      if (data.final_minor === 0) {
        toast.success("Your complimentary Pro subscription is now active!");
        router.push("/account?tab=billing");
        router.refresh();
        return;
      }

      const opened = await openRazorpayCheckout({
        keyId: data.key_id,
        subscriptionId: data.provider_subscription_id,
        planName: data.plan?.name || "PDFNext Pro",
        userEmail: user?.email,
        userName: user?.name,
        onSuccess: () => {
          toast.success("Payment submitted! Your subscription will activate once verified.");
          router.push("/account?tab=billing");
          router.refresh();
        },
        onDismiss: () => {
          toast.message("Checkout closed before completion.");
        },
      });
      if (!opened) {
        toast.success("Subscription order initialized. Configure live Razorpay keys to open checkout modal.");
        router.push("/account?tab=billing");
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Checkout failed. Please try again.");
    } finally {
      setIsSubscribing(null);
    }
  };

  const annualSavings = paidPlan ? computeAnnualSavingsPct(paidPlan) : 0;

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-16 space-y-12">
      {/* Header */}
      <div className="text-center max-w-2xl mx-auto space-y-4">
        <h1 className="text-3xl sm:text-4xl font-semibold tracking-tight text-foreground">
          Simple, transparent pricing
        </h1>
        <p className="text-sm sm:text-base text-muted-foreground">
          Start free with no signup required. Upgrade to PDFNext Pro for higher limits, priority queues, batch processing, and Advanced OCR.
        </p>

        {hasAnnualOption && (
          <div className="inline-flex items-center rounded-full border border-border bg-muted/50 p-1 mt-2">
            <button
              type="button"
              onClick={() => {
                setInterval("month");
                setAppliedCoupon(null);
              }}
              className={cn(
                "rounded-full px-4 py-1.5 text-xs font-medium transition-colors",
                interval === "month"
                  ? "bg-background text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              Monthly
            </button>
            <button
              type="button"
              onClick={() => {
                setInterval("year");
                setAppliedCoupon(null);
              }}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-medium transition-colors",
                interval === "year"
                  ? "bg-background text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              <span>Annual</span>
              {annualSavings > 0 && (
                <Badge variant="secondary" className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 text-[10px] px-1.5 py-0">
                  Save {annualSavings}%
                </Badge>
              )}
            </button>
          </div>
        )}
      </div>

      {activePromo && (
        <div className="max-w-4xl mx-auto rounded-xl border border-primary/30 bg-primary/5 px-4 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs">
          <div className="flex items-center gap-2">
            {activePromo.discount_label && (
              <Badge className="text-[10px] shrink-0">{activePromo.discount_label}</Badge>
            )}
            <span className="font-medium text-foreground">{activePromo.headline}</span>
          </div>
          {activePromo.coupon_code && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-7 text-[11px] font-mono shrink-0"
              onClick={() => setCouponCode(activePromo.coupon_code || "")}
            >
              Use {activePromo.coupon_code}
            </Button>
          )}
        </div>
      )}

      {error && (
        <Alert variant="destructive" className="max-w-3xl mx-auto">
          <AlertCircle className="size-4" />
          <AlertDescription className="text-xs">{error}</AlertDescription>
        </Alert>
      )}

      {/* Plans Grid */}
      {loadingPlans ? (
        <div className="flex justify-center py-12">
          <Loader2 className="size-6 animate-spin text-primary" />
        </div>
      ) : (
        <div className={cn("grid gap-6 max-w-4xl mx-auto items-stretch", plans.length >= 3 ? "md:grid-cols-3" : "md:grid-cols-2")}>
          {plans.map((plan) => {
            const isFree = plan.amount_minor === 0;
            const rawPriceMinor = getPriceMinor(plan, interval);
            const showDiscount = !isFree && appliedCoupon && appliedCoupon.final_minor < rawPriceMinor;
            const displayPriceMinor = showDiscount ? appliedCoupon.final_minor : rawPriceMinor;
            const features = plan.features && plan.features.length > 0 ? plan.features : [];

            return (
              <Card
                key={plan.id}
                className={cn(
                  "flex flex-col justify-between relative",
                  plan.is_recommended
                    ? "border-2 border-primary/70 shadow-lg"
                    : "border border-border"
                )}
              >
                {plan.is_recommended && (
                  <div className="absolute -top-3 right-6">
                    <Badge className="bg-primary text-primary-foreground text-[11px] px-3 py-0.5 shadow-sm">
                      Recommended
                    </Badge>
                  </div>
                )}

                <div>
                  <CardHeader className="space-y-1.5">
                    <CardTitle className="text-lg font-semibold text-foreground">{plan.name}</CardTitle>
                    {plan.description && (
                      <CardDescription className="text-xs">{plan.description}</CardDescription>
                    )}
                    <div className="pt-4 flex items-baseline gap-2">
                      {showDiscount && (
                        <span className="text-base line-through text-muted-foreground tabular-nums">
                          {formatCurrency(rawPriceMinor, plan.currency)}
                        </span>
                      )}
                      <span className="text-3xl font-semibold tabular-nums text-foreground">
                        {formatCurrency(displayPriceMinor, plan.currency)}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {isFree ? "forever" : interval === "year" ? "/ year" : "/ month"}
                      </span>
                    </div>
                  </CardHeader>

                  <CardContent className="space-y-3 text-xs">
                    <ul className="space-y-2.5">
                      {features.map((feat, idx) => (
                        <li key={idx} className="flex items-start gap-2.5">
                          <Check className="size-3.5 mt-0.5 text-primary shrink-0" />
                          <span className="text-muted-foreground">{feat}</span>
                        </li>
                      ))}
                    </ul>
                  </CardContent>
                </div>

                <CardFooter className="pt-6">
                  {isFree ? (
                    <Button variant="outline" className="w-full h-10 text-xs font-semibold" asChild>
                      <Link href="/tools">Start processing free</Link>
                    </Button>
                  ) : (
                    <Button
                      className="w-full h-10 text-xs font-semibold"
                      disabled={isSubscribing === plan.code}
                      onClick={() => handleSubscribe(plan.code)}
                    >
                      {isSubscribing === plan.code && <Loader2 className="mr-2 size-3.5 animate-spin" />}
                      Upgrade to {plan.name}
                    </Button>
                  )}
                </CardFooter>
              </Card>
            );
          })}
        </div>
      )}

      {/* Coupon input */}
      {paidPlan && (
        <div className="max-w-md mx-auto rounded-xl border border-border bg-card p-4 space-y-3">
          <div className="flex items-center gap-2 text-xs font-medium text-foreground">
            <Tag className="size-3.5 text-primary" />
            <span>Have a coupon code?</span>
          </div>
          <div className="flex gap-2">
            <Input
              value={couponCode}
              onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
              placeholder="ENTER CODE"
              className="h-9 text-xs font-mono uppercase"
            />
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleApplyCoupon}
              disabled={validatingCoupon || !couponCode.trim()}
              className="h-9 text-xs shrink-0"
            >
              {validatingCoupon && <Loader2 className="mr-1.5 size-3 animate-spin" />}
              Apply
            </Button>
          </div>
          {appliedCoupon && (
            <div className="space-y-2">
              <div className="flex items-center justify-between rounded-lg bg-emerald-50 dark:bg-emerald-950/40 px-3 py-2 text-[11px] text-emerald-800 dark:text-emerald-200">
                <span>
                  <strong>{appliedCoupon.code}</strong> applied — saving{" "}
                  {formatCurrency(appliedCoupon.discount_minor, appliedCoupon.currency)}
                </span>
                <button
                  type="button"
                  aria-label="Remove coupon"
                  onClick={() => setAppliedCoupon(null)}
                  className="hover:opacity-70"
                >
                  <X className="size-3.5" />
                </button>
              </div>
              {taxInfo && taxInfo.tax_rate_bps > 0 && appliedCoupon.final_minor > 0 && (
                <p className="text-[11px] text-muted-foreground text-right tabular-nums">
                  Final total: <strong>{formatCurrency(appliedCoupon.final_minor, appliedCoupon.currency)}</strong> (incl. {(taxInfo.tax_rate_bps / 100).toFixed(0)}% {taxInfo.tax_label})
                </p>
              )}
            </div>
          )}
        </div>
      )}

      {/* Feature Comparison Table */}
      <div className="max-w-4xl mx-auto space-y-4">
        <h2 className="text-xl font-semibold tracking-tight text-center">Compare Free vs Pro</h2>
        <div className="overflow-x-auto rounded-xl border border-border">
          <table className="w-full text-xs">
            <thead className="bg-muted/50 text-left">
              <tr>
                <th className="px-4 py-3 font-semibold">Feature</th>
                <th className="px-4 py-3 font-semibold">Free Plan</th>
                <th className="px-4 py-3 font-semibold text-primary">PDFNext Pro</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              <tr>
                <td className="px-4 py-3 font-medium">Per-tool usage limit</td>
                <td className="px-4 py-3 text-muted-foreground">4 successful ops / rolling hour</td>
                <td className="px-4 py-3 font-medium">No free-tier hourly cap (fair use)</td>
              </tr>
              <tr>
                <td className="px-4 py-3 font-medium">Max server file size</td>
                <td className="px-4 py-3 text-muted-foreground tabular-nums">40 MB</td>
                <td className="px-4 py-3 font-medium tabular-nums">200 MB</td>
              </tr>
              <tr>
                <td className="px-4 py-3 font-medium">Processing priority</td>
                <td className="px-4 py-3 text-muted-foreground">Standard queue</td>
                <td className="px-4 py-3 font-medium">Priority queue</td>
              </tr>
              <tr>
                <td className="px-4 py-3 font-medium">OCR PDF</td>
                <td className="px-4 py-3 text-muted-foreground">Standard OCR</td>
                <td className="px-4 py-3 font-medium">Advanced OCR</td>
              </tr>
              <tr>
                <td className="px-4 py-3 font-medium">Batch processing</td>
                <td className="px-4 py-3 text-muted-foreground tabular-nums">1 file</td>
                <td className="px-4 py-3 font-medium tabular-nums">Up to 10 files</td>
              </tr>
              <tr>
                <td className="px-4 py-3 font-medium">Temporary file retention</td>
                <td className="px-4 py-3 text-muted-foreground tabular-nums">60 minutes</td>
                <td className="px-4 py-3 font-medium tabular-nums">24 hours</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      {/* Trust Footer */}
      <div className="max-w-2xl mx-auto text-center text-xs text-muted-foreground space-y-2">
        <p className="inline-flex items-center gap-1.5 font-medium text-foreground">
          <Shield className="size-3.5 text-primary" />
          Secure payments powered by Razorpay. Cancel anytime from Account Settings.
        </p>
        <p>
          Subscriptions remain active through the end of your current billing period if cancelled. See our{" "}
          <Link href="/refund-policy" className="underline hover:text-foreground">Refund Policy</Link> and{" "}
          <Link href="/terms-of-service" className="underline hover:text-foreground">Terms of Service</Link>.
        </p>
      </div>
    </div>
  );
}
