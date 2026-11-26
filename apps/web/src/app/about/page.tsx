import type { Metadata } from "next";
import { AboutContent } from "@/components/about/AboutContent";
import { getCanonicalUrl } from "@/config/seo";

export const metadata: Metadata = {
  title: "About Us — PDFFlow | Built by BarakWebsoft",
  description:
    "Learn about PDFFlow, our privacy-first approach to PDF tools, founder Rakibul Ariyan, and the BarakWebsoft product ecosystem.",
  alternates: {
    canonical: getCanonicalUrl("/about"),
  },
  openGraph: {
    title: "About Us — PDFFlow | Technology Built with Purpose",
    description:
      "PDFFlow is an independently developed document toolkit by BarakWebsoft, founded by Rakibul Ariyan.",
    url: getCanonicalUrl("/about"),
    type: "website",
  },
  twitter: {
    card: "summary",
    title: "About Us — PDFFlow",
    description:
      "Learn about PDFFlow, founder Rakibul Ariyan, and the BarakWebsoft product ecosystem.",
  },
};

export default function AboutPage() {
  return <AboutContent />;
}
