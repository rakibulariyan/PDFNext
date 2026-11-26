"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  ChevronRight,
  MessageSquare,
  Calendar,
} from "lucide-react";
import type { LegalDocumentData, LegalSlug } from "@/config/legal";

interface LegalPageLayoutProps {
  initialDoc: LegalDocumentData;
  /** When true, fetches latest published version from /api/v1/legal/{slug} if updated by Admin */
  syncFromApi?: boolean;
}

const RELATED_LEGAL_LINKS: Array<{ slug: LegalSlug; label: string; href: string }> = [
  { slug: "privacy-policy", label: "Privacy Policy", href: "/privacy-policy" },
  { slug: "terms-of-service", label: "Terms of Service", href: "/terms-of-service" },
  { slug: "refund-policy", label: "Refund Policy", href: "/refund-policy" },
];

export function LegalPageLayout({ initialDoc, syncFromApi = true }: LegalPageLayoutProps) {
  const [doc, setDoc] = useState<LegalDocumentData>(initialDoc);

  useEffect(() => {
    if (!syncFromApi) return;
    let active = true;
    fetch(`/api/v1/legal/${initialDoc.slug}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active && data && Array.isArray(data.sections) && data.sections.length > 0) {
          setDoc(data);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [initialDoc.slug, syncFromApi]);

  const relatedDocs = RELATED_LEGAL_LINKS.filter((item) => item.slug !== doc.slug);

  return (
    <div className="w-full max-w-[860px] mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14 lg:py-16">
      {/* Breadcrumb Navigation */}
      <nav aria-label="Breadcrumb" className="mb-6 sm:mb-8">
        <ol className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
          <li>
            <Link href="/" className="hover:text-[#2563EB] dark:hover:text-blue-400 transition-colors">
              Home
            </Link>
          </li>
          <li aria-hidden="true">
            <ChevronRight className="size-3.5" />
          </li>
          <li>
            <span>Legal</span>
          </li>
          <li aria-hidden="true">
            <ChevronRight className="size-3.5" />
          </li>
          <li className="font-medium text-[#161616] dark:text-slate-200 truncate">
            {doc.title}
          </li>
        </ol>
      </nav>

      {/* Primary Legal Document Reading Column */}
      <article className="w-full space-y-8">
        {/* Header */}
        <header className="space-y-4 border-b border-slate-200/90 dark:border-white/[0.08] pb-6 sm:pb-8">
          <h1 className="text-[32px] sm:text-[40px] font-bold tracking-tight text-[#161616] dark:text-white leading-[1.15]">
            {doc.title}
          </h1>
          <p className="text-[15px] sm:text-base text-slate-600 dark:text-on-surface-variant leading-relaxed">
            {doc.description}
          </p>
          <div className="inline-flex items-center gap-2 text-xs font-mono text-slate-500 dark:text-slate-400 bg-slate-100/80 dark:bg-surface-container px-3 py-1.5 rounded-lg border border-slate-200/70 dark:border-white/[0.06]">
            <Calendar className="size-3.5 text-[#2563EB] dark:text-blue-400" />
            <span>Last Updated: {doc.last_updated_label}</span>
          </div>
        </header>

        {/* Numbered Legal Sections */}
        <div className="divide-y divide-slate-200/80 dark:divide-white/[0.08]">
          {doc.sections.map((section) => (
            <section
              key={section.id}
              id={section.id}
              className="py-6 sm:py-7 first:pt-0 scroll-mt-24 space-y-3.5"
            >
              <h2 className="text-[20px] sm:text-[22px] font-bold tracking-tight text-[#161616] dark:text-white leading-snug">
                {section.title}
              </h2>
              <div className="space-y-3 text-[15px] sm:text-base text-slate-700 dark:text-slate-300 leading-[1.75]">
                {section.paragraphs.map((p, idx) => (
                  <p key={idx}>{p}</p>
                ))}
              </div>
              {section.bullets && section.bullets.length > 0 && (
                <ul className="list-disc pl-5 sm:pl-6 space-y-2 text-[15px] sm:text-base text-slate-700 dark:text-slate-300 leading-[1.7]">
                  {section.bullets.map((b, idx) => (
                    <li key={idx}>{b}</li>
                  ))}
                </ul>
              )}
            </section>
          ))}
        </div>

        {/* Related Legal Documents + Contact Support CTA */}
        <footer className="pt-6 border-t border-slate-200/90 dark:border-white/[0.08] space-y-6">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="text-slate-500 dark:text-slate-400 font-medium">
              Related Legal Documents:
            </span>
            {relatedDocs.map((rel) => (
              <Link
                key={rel.slug}
                href={rel.href}
                className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-surface-container-lowest text-[#161616] dark:text-slate-200 hover:border-[#2563EB]/50 hover:text-[#2563EB] dark:hover:text-blue-400 font-medium transition-colors"
              >
                {rel.label}
              </Link>
            ))}
          </div>

          <div className="rounded-2xl border border-slate-200/90 dark:border-white/[0.08] bg-white dark:bg-surface-container-lowest/90 p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xs">
            <div className="space-y-1">
              <h3 className="text-sm sm:text-base font-bold text-[#161616] dark:text-white">
                Questions about this policy?
              </h3>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-on-surface-variant">
                Reach out to our team if you need clarification or have a privacy or billing inquiry.
              </p>
            </div>
            <Link
              href="/contact"
              className="shrink-0 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white text-xs sm:text-sm font-semibold transition-colors"
            >
              <MessageSquare className="size-4" />
              <span>Contact Support</span>
            </Link>
          </div>
        </footer>
      </article>
    </div>
  );
}
