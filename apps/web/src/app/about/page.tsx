import type { Metadata } from "next";
import { AboutContent } from "@/components/about/AboutContent";
import { getCanonicalUrl } from "@/config/seo";

export const metadata: Metadata = {
  title: "About Us â€” PDFNext | Built by BarakWebsoft",
  description:
    "Learn about PDFNext, our privacy-first approach to PDF tools, founder Rakibul Ariyan, and the BarakWebsoft product ecosystem.",
  alternates: {
    canonical: getCanonicalUrl("/about"),
  },
  openGraph: {
    title: "About Us â€” PDFNext | Technology Built with Purpose",
    description:
      "PDFNext is an independently developed document toolkit by BarakWebsoft, founded by Rakibul Ariyan.",
    url: getCanonicalUrl("/about"),
    type: "website",
  },
  twitter: {
    card: "summary",
    title: "About Us â€” PDFNext",
    description:
      "Learn about PDFNext, founder Rakibul Ariyan, and the BarakWebsoft product ecosystem.",
  },
};

export default function AboutPage() {
  return <AboutContent />;
}
