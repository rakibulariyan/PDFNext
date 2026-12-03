import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, BookOpen, ChevronRight, Clock } from "lucide-react";
import { RESOURCE_ARTICLES } from "@/config/resources";
import { getCanonicalUrl } from "@/config/seo";
import { Badge } from "@/components/ui/badge";

export const metadata: Metadata = {
  title: "PDF Guides & Tutorials — Learn PDF Editing, Conversion & OCR | PDFNext",
  description:
    "Explore practical guides and tutorials on how to edit PDFs online, convert PDF to Word or Excel, compress large files, merge documents, and run OCR.",
  alternates: {
    canonical: getCanonicalUrl("/resources"),
  },
  robots: {
    index: true,
    follow: true,
  },
  openGraph: {
    title: "PDF Guides & Tutorials | PDFNext",
    description:
      "Step-by-step tutorials for editing, converting, compressing, merging, and managing PDF documents with PDFNext.",
    url: getCanonicalUrl("/resources"),
    siteName: "PDFNext",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "PDF Guides & Tutorials | PDFNext",
    description:
      "Practical guides for editing, converting, compressing, and organizing PDF files online.",
  },
};

export default function ResourcesIndexPage() {
  const breadcrumbJsonLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      {
        "@type": "ListItem",
        position: 1,
        name: "Home",
        item: getCanonicalUrl("/"),
      },
      {
        "@type": "ListItem",
        position: 2,
        name: "Resources",
        item: getCanonicalUrl("/resources"),
      },
    ],
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 md:py-14 space-y-10">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }}
      />

      <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-on-surface-variant">
        <Link href="/" className="hover:text-slate-900 dark:hover:text-white transition-colors">
          Home
        </Link>
        <ChevronRight className="size-3" />
        <span className="text-slate-900 dark:text-white font-semibold">Resources</span>
      </nav>

      <header className="max-w-3xl space-y-3">
        <div className="inline-flex items-center gap-2 text-xs font-mono font-semibold uppercase tracking-wider text-[#0866D9] dark:text-[#35B8FF]">
          <BookOpen className="size-4" />
          <span>PDFNext Guides &amp; Tutorials</span>
        </div>
        <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 dark:text-white">
          Practical PDF Guides &amp; Document Workflows
        </h1>
        <p className="text-sm sm:text-base text-slate-600 dark:text-on-surface-variant leading-relaxed">
          Clear, step-by-step instructions to help you edit, convert, compress, merge, and make PDFs searchable—with honest guidance on formatting and file limits.
        </p>
      </header>

      <section aria-label="Educational articles" className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {RESOURCE_ARTICLES.map((article) => (
          <article
            key={article.slug}
            className="group rounded-2xl border border-slate-200/90 dark:border-white/[0.08] bg-white dark:bg-surface-container-lowest/90 p-6 shadow-xs hover:border-[#0866D9]/40 dark:hover:border-[#35B8FF]/40 transition-all flex flex-col justify-between gap-5"
          >
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <Badge variant="mono">{article.category}</Badge>
                <span className="inline-flex items-center gap-1 text-xs text-slate-500 dark:text-slate-400">
                  <Clock className="size-3.5" />
                  {article.readingTime}
                </span>
              </div>
              <h2 className="text-lg font-bold tracking-tight text-slate-900 dark:text-white group-hover:text-[#0866D9] dark:group-hover:text-[#35B8FF] transition-colors">
                <Link href={`/resources/${article.slug}`}>{article.title}</Link>
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-on-surface-variant leading-relaxed">
                {article.summary}
              </p>
            </div>

            <div className="pt-3 border-t border-slate-100 dark:border-white/[0.06] flex items-center justify-between">
              <Link
                href={`/resources/${article.slug}`}
                className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-[#0866D9] dark:text-[#35B8FF] hover:underline"
              >
                <span>Read guide</span>
                <ArrowRight className="size-3.5" />
              </Link>
              <Link
                href={`/tools/${article.primaryToolSlug}`}
                className="text-xs text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors"
              >
                Open tool →
              </Link>
            </div>
          </article>
        ))}
      </section>
    </div>
  );
}
