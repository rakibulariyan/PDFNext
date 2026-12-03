import type { Metadata } from "next";
import { LEGAL_DOCUMENTS } from "@/config/legal";
import { LegalPageLayout } from "@/components/legal/LegalPageLayout";
import { getCanonicalUrl } from "@/config/seo";

export const metadata: Metadata = {
  title: "Terms of Service â€” PDFNext",
  description:
    "Terms and conditions for using PDFNext's browser-based and server-assisted PDF tools and Pro Monthly subscriptions.",
  alternates: {
    canonical: getCanonicalUrl("/terms-of-service"),
  },
  robots: { index: false, follow: true },
};

export default function TermsOfServicePage() {
  return <LegalPageLayout initialDoc={LEGAL_DOCUMENTS["terms-of-service"]} />;
}
