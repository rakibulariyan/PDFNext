import type { Metadata } from "next";
import { HelpCircle } from "lucide-react";
import { FaqDirectory } from "@/components/faq/FaqDirectory";
import { getCanonicalUrl } from "@/config/seo";

export const metadata: Metadata = {
  title: "Frequently Asked Questions â€” PDFNext",
  description:
    "Find answers to common questions about using PDFNext, including browser vs. server processing, file limits, privacy, security, and Pro plans.",
  alternates: {
    canonical: getCanonicalUrl("/faq"),
  },
  openGraph: {
    title: "Frequently Asked Questions â€” PDFNext",
    description:
      "Answers to common questions about PDFNext PDF tools, privacy, file limits, and pricing.",
    url: getCanonicalUrl("/faq"),
    type: "website",
  },
};

export default function FaqPage() {
  return (
    <div className="w-full max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16 lg:py-20">
      {/* Hero Section */}
      <header className="text-center space-y-3 max-w-2xl mx-auto mb-10 sm:mb-12">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-50 dark:bg-blue-500/10 border border-blue-200/80 dark:border-blue-500/20 text-xs font-mono font-semibold text-[#2563EB] dark:text-blue-400 uppercase tracking-wider">
          <HelpCircle className="size-3.5" />
          <span>Help Center</span>
        </div>
        <h1 className="text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-[#161616] dark:text-white">
          Frequently Asked Questions
        </h1>
        <p className="text-sm sm:text-base text-slate-600 dark:text-on-surface-variant leading-relaxed">
          Find answers to common questions about using PDFNext.
        </p>
      </header>

      {/* Searchable & Filterable FAQ Directory */}
      <FaqDirectory />
    </div>
  );
}
