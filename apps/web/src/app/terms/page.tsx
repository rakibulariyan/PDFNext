import { Metadata } from "next";

export const metadata: Metadata = {
  title: "Terms of Service — PDFFlow",
  description: "Terms and conditions for utilizing the PDFFlow online PDF toolkit and subscription services.",
};

export default function TermsOfServicePage() {
  return (
    <div className="container max-w-3xl py-12 space-y-8 text-foreground">
      <div className="space-y-2 border-b pb-6">
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">Terms of service</h1>
        <p className="text-xs text-muted-foreground">Last updated: November 21, 2026</p>
      </div>

      <div className="space-y-6 text-xs sm:text-sm leading-relaxed text-muted-foreground">
        <section className="space-y-2">
          <h2 className="text-base font-semibold text-foreground">1. Acceptance of terms</h2>
          <p>
            By accessing or using PDFFlow, you agree to be bound by these Terms of Service. If you do not agree to these terms, you may not access or use our platform.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-lg font-bold text-foreground">2. Acceptable Use Policy</h2>
          <p>
            You agree to use PDFFlow only for lawful document manipulation purposes. You explicitly agree not to:
          </p>
          <ul className="list-disc pl-5 space-y-1">
            <li>Upload documents containing malware, viruses, exploit payloads, or destructive code.</li>
            <li>Process, distribute, or store unlawful, defamatory, or copyright-infringing material.</li>
            <li>Attempt to bypass, probe, or tamper with resource caps, rate limits, or server sandboxes.</li>
            <li>Perform automated denial-of-service or volumetric attacks against our API infrastructure.</li>
          </ul>
        </section>

        <section className="space-y-2">
          <h2 className="text-lg font-bold text-foreground">3. Processing Limits and Fair Usage</h2>
          <p>
            To maintain service reliability for all users on our infrastructure, free and paid accounts are subject to bounded processing quotas, per-file size limits (40 MB for free, 200 MB for Pro), and execution timeouts. We reserve the right to temporarily throttle or terminate processes exceeding documented constraints.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-lg font-bold text-foreground">4. Subscriptions and Payments</h2>
          <p>
            Pro subscriptions are billed monthly in advance via Razorpay. Subscriptions automatically renew until explicitly cancelled by the user from their Account portal. All prices are inclusive of applicable taxes.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-lg font-bold text-foreground">5. Disclaimer of Warranties</h2>
          <p>
            PDFFlow is provided on an &quot;AS IS&quot; and &quot;AS AVAILABLE&quot; basis without warranties of any kind. While we utilize industry-standard parsing and cryptographic engines, we do not guarantee that file conversions will be 100% error-free across all non-standard PDF specifications.
          </p>
        </section>
      </div>
    </div>
  );
}
