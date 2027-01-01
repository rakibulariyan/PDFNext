/**
 * Privacy-safe GA4 conversion event tracker for PDFNext.
 * Never sends document contents, filenames, emails, passwords, tokens, or private URLs.
 */
export type AnalyticsEventName =
  | "tool_view"
  | "tool_started"
  | "tool_completed"
  | "tool_failed"
  | "result_downloaded"
  | "sign_up"
  | "login"
  | "free_limit_reached"
  | "upgrade_clicked"
  | "pricing_viewed"
  | "coupon_claimed"
  | "coupon_applied"
  | "begin_checkout"
  | "purchase"
  | "subscription_renewed"
  | "subscription_cancelled";

declare global {
  interface Window {
    gtag?: (...args: unknown[]) => void;
  }
}

export function trackEvent(
  eventName: AnalyticsEventName,
  params?: Record<string, string | number | boolean>
) {
  if (typeof window === "undefined") return;
  if (!process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID) return;
  if (typeof window.gtag !== "function") return;
  window.gtag("event", eventName, params || {});
}
