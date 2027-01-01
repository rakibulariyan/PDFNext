"use client";

import { useState } from "react";
import { Loader2, CreditCard } from "lucide-react";
import { Button } from "@/components/ui/button";
import { openRazorpayOrderCheckout } from "@/lib/razorpay-checkout";

interface RazorpayPayButtonProps {
  amount?: number; // paise (>= 100)
  currency?: string;
  planCode?: string;
  billingInterval?: "month" | "year" | "quarter";
  couponCode?: string;
  description?: string;
  label?: string;
  userEmail?: string;
  userName?: string | null;
  className?: string;
  onSuccess?: (result: { order_id: string; payment_id: string }) => void;
  onDismiss?: () => void;
  onError?: (message: string) => void;
}

export function RazorpayPayButton({
  amount,
  currency = "INR",
  planCode,
  billingInterval = "month",
  couponCode,
  description,
  label = "Pay with Razorpay",
  userEmail,
  userName,
  className,
  onSuccess,
  onDismiss,
  onError,
}: RazorpayPayButtonProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handlePay = async () => {
    if (loading) return;
    setError(null);
    setLoading(true);

    try {
      const res = await fetch("/api/v1/billing/create-order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          amount,
          currency,
          plan_code: planCode,
          billing_interval: billingInterval,
          coupon_code: couponCode,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const msg =
          data.detail?.error?.message || "Could not create Razorpay payment order.";
        setError(msg);
        onError?.(msg);
        return;
      }

      await openRazorpayOrderCheckout({
        keyId: data.key_id,
        orderId: data.order_id,
        amount: data.amount,
        currency: data.currency,
        description,
        userEmail,
        userName,
        onVerified: (result) => {
          onSuccess?.(result);
        },
        onDismiss: () => {
          onDismiss?.();
        },
        onError: (msg) => {
          setError(msg);
          onError?.(msg);
        },
      });
    } catch {
      const msg = "Network error while starting checkout. Please try again.";
      setError(msg);
      onError?.(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex flex-col gap-2">
      <Button type="button" disabled={loading} onClick={handlePay} className={className}>
        {loading ? (
          <Loader2 className="mr-2 size-4 animate-spin" />
        ) : (
          <CreditCard className="mr-2 size-4" />
        )}
        {loading ? "Starting checkout..." : label}
      </Button>
      {error && (
        <p role="alert" className="text-xs font-medium text-red-600 dark:text-red-400">
          {error}
        </p>
      )}
    </div>
  );
}
