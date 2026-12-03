import Link from "next/link";
import { ArrowRight, HelpCircle } from "lucide-react";
import { FEATURED_FAQS } from "@/config/faqs";
import { FaqAccordion } from "@/components/faq/FaqAccordion";

export function HomeFaqSection() {
  return (
    <section
      id="faq"
      aria-labelledby="home-faq-heading"
      className="w-full border-t border-slate-200/80 dark:border-white/[0.08] bg-white/60 dark:bg-surface-dim/40 py-14 sm:py-20"
    >
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col gap-8 sm:gap-10">
        {/* Section Header */}
        <div className="flex flex-col items-center text-center gap-2.5 max-w-2xl mx-auto">
          <div className="inline-flex items-center gap-2 text-xs font-mono font-semibold text-[#2563EB] dark:text-blue-400 uppercase tracking-wider">
            <HelpCircle className="size-4" />
            <span>NEED HELP?</span>
          </div>
          <h2
            id="home-faq-heading"
            className="text-2xl sm:text-3xl font-bold tracking-tight text-[#161616] dark:text-white"
          >
            Frequently Asked Questions
          </h2>
          <p className="text-sm sm:text-base text-slate-600 dark:text-on-surface-variant leading-relaxed">
            Everything you need to know about working with PDFs on PDFNext.
          </p>
        </div>

        {/* Featured Accordion List */}
        <FaqAccordion items={FEATURED_FAQS} />

        {/* View All FAQs CTA */}
        <div className="flex justify-center pt-1">
          <Link
            href="/faq"
            className="group inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-white dark:bg-surface-container-lowest border border-slate-200 dark:border-white/10 hover:border-[#2563EB]/50 dark:hover:border-blue-500/40 text-sm font-semibold text-[#161616] dark:text-slate-100 hover:text-[#2563EB] dark:hover:text-blue-400 shadow-xs hover:shadow-card-elevation transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:ring-offset-2 dark:focus-visible:ring-offset-[#090D16]"
          >
            <span>View All FAQs</span>
            <ArrowRight className="size-4 transition-transform duration-200 group-hover:translate-x-0.5" />
          </Link>
        </div>
      </div>
    </section>
  );
}
