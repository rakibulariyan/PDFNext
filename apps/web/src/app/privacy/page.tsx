import type { Metadata } from "next";
import { LEGAL_DOCUMENTS } from "@/config/legal";
import { LegalPageLayout } from "@/components/legal/LegalPageLayout";
import { getCanonicalUrl } from "@/config/seo";

export const metadata: Metadata = {
  title: "Privacy Policy â€” PDFNext",
  description:
    "Read how PDFNext handles data, local browser processing, server-assisted PDF compression/encryption, and 60-minute temporary file deletion.",
  alternates: {
    canonical: getCanonicalUrl("/privacy-policy"),
  },
  robots: { index: false, follow: true },
};

export default function PrivacyPolicyPage() {
  return <LegalPageLayout initialDoc={LEGAL_DOCUMENTS["privacy-policy"]} />;
}
