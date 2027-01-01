declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => {
      open: () => void;
      on: (event: string, callback: (response: RazorpayFailedResponse) => void) => void;
    };
  }
}

export interface RazorpaySuccessResponse {
  razorpay_payment_id: string;
  razorpay_order_id: string;
  razorpay_signature: string;
}

export interface RazorpayFailedResponse {
  error?: {
    code?: string;
    description?: string;
    reason?: string;
  };
}

export function loadRazorpayScript(): Promise<boolean> {
  if (typeof window === "undefined") return Promise.resolve(false);
  if (window.Razorpay) return Promise.resolve(true);

  return new Promise((resolve) => {
    const existing = document.querySelector(
      'script[src="https://checkout.razorpay.com/v1/checkout.js"]'
    );
    if (existing) {
      existing.addEventListener("load", () => resolve(true));
      existing.addEventListener("error", () => resolve(false));
      return;
    }
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.async = true;
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

export async function openRazorpayCheckout(options: {
  keyId: string;
  subscriptionId: string;
  planName: string;
  userEmail?: string;
  userName?: string | null;
  onSuccess: () => void;
  onDismiss: () => void;
  onError?: (message: string) => void;
}): Promise<boolean> {
  const key = options.keyId || process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID || "";
  if (!key || key.includes("placeholder")) {
    return false;
  }
  const loaded = await loadRazorpayScript();
  if (!loaded || !window.Razorpay) {
    return false;
  }

  const rzp = new window.Razorpay({
    key,
    subscription_id: options.subscriptionId,
    name: "PDFNext",
    description: `${options.planName} Subscription`,
    prefill: {
      email: options.userEmail || undefined,
      name: options.userName || undefined,
    },
    theme: {
      color: "#2563EB",
    },
    handler: () => {
      // Never activate subscription client-side — webhook verification is authoritative.
      options.onSuccess();
    },
    modal: {
      ondismiss: () => {
        options.onDismiss();
      },
    },
  });

  if (typeof rzp.on === "function") {
    rzp.on("payment.failed", (response: RazorpayFailedResponse) => {
      options.onError?.(
        response?.error?.description || "Payment failed. Please try another method."
      );
    });
  }

  rzp.open();
  return true;
}

export async function openRazorpayOrderCheckout(options: {
  keyId?: string;
  orderId: string;
  amount: number;
  currency: string;
  description?: string;
  userEmail?: string;
  userName?: string | null;
  onVerified: (result: { order_id: string; payment_id: string }) => void;
  onDismiss: () => void;
  onError: (message: string) => void;
}): Promise<boolean> {
  const key = options.keyId || process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID || "";
  if (!key || key.includes("placeholder")) {
    options.onError("Razorpay Key ID is not configured.");
    return false;
  }

  const loaded = await loadRazorpayScript();
  if (!loaded || !window.Razorpay) {
    options.onError("Could not load Razorpay Checkout script. Check your network connection.");
    return false;
  }

  const rzp = new window.Razorpay({
    key,
    amount: options.amount,
    currency: options.currency,
    order_id: options.orderId,
    name: "PDFNext",
    description: options.description || "PDFNext Payment",
    prefill: {
      email: options.userEmail || undefined,
      name: options.userName || undefined,
    },
    theme: {
      color: "#2563EB",
    },
    handler: async (response: RazorpaySuccessResponse) => {
      try {
        const verifyRes = await fetch("/api/v1/billing/verify-payment", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({
            razorpay_payment_id: response.razorpay_payment_id,
            razorpay_order_id: response.razorpay_order_id,
            razorpay_signature: response.razorpay_signature,
          }),
        });
        const verifyData = await verifyRes.json().catch(() => ({}));
        if (!verifyRes.ok || !verifyData?.verified) {
          options.onError(
            verifyData.detail?.error?.message || "Payment signature verification failed."
          );
          return;
        }
        options.onVerified({
          order_id: verifyData.order_id,
          payment_id: verifyData.payment_id,
        });
      } catch {
        options.onError("Unable to verify payment with the server. Please contact support.");
      }
    },
    modal: {
      ondismiss: () => {
        options.onDismiss();
      },
    },
  });

  if (typeof rzp.on === "function") {
    rzp.on("payment.failed", (response: RazorpayFailedResponse) => {
      options.onError(
        response?.error?.description || "Payment failed. Please try again or use another method."
      );
    });
  }

  rzp.open();
  return true;
}
