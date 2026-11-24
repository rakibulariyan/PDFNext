import { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Refund & Cancellation Policy — PDFFlow",
  description: "Learn about subscription cancellations, billing cycles, and refund eligibility at PDFFlow.",
};

export default function RefundPolicyPage() {
  return (
    <div className="container max-w-3xl py-12 space-y-8 text-foreground">
      <div className="space-y-2 border-b pb-6">
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">Refund & cancellation policy</h1>
        <p className="text-xs text-muted-foreground">Last updated: November 21, 2026</p>
      </div>

      <div className="space-y-6 text-xs sm:text-sm leading-relaxed text-muted-foreground">
        <section className="space-y-2">
          <h2 className="text-base font-semibold text-foreground">1. Subscription cancellation</h2>
          <p>
            You may cancel your PDFFlow Pro subscription at any time with a single click from your{" "}
            <Link href="/account" className="text-primary hover:underline font-medium">
              Account Overview
            </Link>{" "}
            dashboard.
          </p>
          <p>
            Upon cancellation, your Pro entitlements (including 200 MB file caps, 24-hour retention, and priority worker queues) will remain fully active until the conclusion of your current billing period. You will not be billed on subsequent renewal dates.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-lg font-bold text-foreground">2. 7-Day Money-Back Guarantee</h2>
          <p>
            If you experience a verified technical defect or failure with our service within <strong>7 days</strong> of your initial subscription purchase, we will issue a full refund upon request.
          </p>
          <p>
            To request a refund under our guarantee, contact our support team at <a href="mailto:support@pdfflow.com" className="text-primary hover:underline">support@pdfflow.com</a> with your registered email and the payment transaction reference.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-lg font-bold text-foreground">3. Processing Timeframe</h2>
          <p>
            Approved refunds are initiated immediately and processed through our payment gateway provider (Razorpay). Depending on your bank or card issuer, credited funds typically reflect in your original payment account within 5 to 7 business days.
          </p>
        </section>
      </div>
    </div>
  );
}
