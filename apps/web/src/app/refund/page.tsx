import type { Metadata } from "next";
import { LEGAL_DOCUMENTS } from "@/config/legal";
import { LegalPageLayout } from "@/components/legal/LegalPageLayout";
import { getCanonicalUrl } from "@/config/seo";

export const metadata: Metadata = {
  title: "Refund Policy â€” PDFNext",
  description:
    "Learn about PDFNext Pro Monthly subscription cancellations, billing error resolution, and refund requests via Razorpay.",
  alternates: {
    canonical: getCanonicalUrl("/refund-policy"),
  },
  robots: { index: false, follow: true },
};

export default function RefundPolicyPage() {
  return <LegalPageLayout initialDoc={LEGAL_DOCUMENTS["refund-policy"]} />;
}
