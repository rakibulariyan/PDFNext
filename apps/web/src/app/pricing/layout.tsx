import type { Metadata } from "next";
import { getCanonicalUrl } from "@/config/seo";

export const metadata: Metadata = {
  title: "Pricing Plans â€” Free & Pro Monthly | PDFNext",
  description:
    "Use all browser-based PDF tools free with no sign-up. Upgrade to PDFNext Pro Monthly (â‚¹499/month) for 200 MB file limits, batch processing, priority queues, and 24-hour retention.",
  alternates: {
    canonical: getCanonicalUrl("/pricing"),
  },
  openGraph: {
    title: "PDFNext Pricing â€” Free & Pro Monthly Plans",
    description:
      "Compare PDFNext Free (â‚¹0) and Pro Monthly (â‚¹499/month) plans for online PDF processing.",
    url: getCanonicalUrl("/pricing"),
    type: "website",
  },
};

export default function PricingLayout({ children }: { children: React.ReactNode }) {
  return children;
}
