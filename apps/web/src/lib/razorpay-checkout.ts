declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => {
      open: () => void;
    };
  }
}

export function loadRazorpayScript(): Promise<boolean> {
  if (typeof window === "undefined") return Promise.resolve(false);
  if (window.Razorpay) return Promise.resolve(true);

  return new Promise((resolve) => {
    const existing = document.querySelector('script[src="https://checkout.razorpay.com/v1/checkout.js"]');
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
}): Promise<boolean> {
  if (!options.keyId || options.keyId.includes("placeholder")) {
    return false;
  }
  const loaded = await loadRazorpayScript();
  if (!loaded || !window.Razorpay) {
    return false;
  }

  const rzp = new window.Razorpay({
    key: options.keyId,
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
  rzp.open();
  return true;
}
