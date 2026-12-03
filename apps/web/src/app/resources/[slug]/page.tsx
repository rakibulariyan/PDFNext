import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight, ChevronRight, Clock, Wrench } from "lucide-react";
import { RESOURCE_ARTICLES, getResourceBySlug } from "@/config/resources";
import { TOOLS } from "@/config/tools";
import { getCanonicalUrl } from "@/config/seo";
import { Badge } from "@/components/ui/badge";

interface ResourceArticlePageProps {
  params: { slug: string };
}

export function generateStaticParams() {
  return RESOURCE_ARTICLES.map((article) => ({ slug: article.slug }));
}

export function generateMetadata({ params }: ResourceArticlePageProps): Metadata {
  const article = getResourceBySlug(params.slug);
  if (!article) return {};

  const url = getCanonicalUrl(`/resources/${article.slug}`);

  return {
    title: article.seoTitle,
    description: article.metaDescription,
    alternates: {
      canonical: url,
    },
    robots: {
      index: true,
      follow: true,
    },
    openGraph: {
      title: article.seoTitle,
      description: article.metaDescription,
      url,
      siteName: "PDFNext",
      type: "article",
      publishedTime: article.publishedAt,
      modifiedTime: article.updatedAt,
    },
    twitter: {
      card: "summary_large_image",
      title: article.seoTitle,
      description: article.metaDescription,
    },
  };
}

export default function ResourceArticlePage({ params }: ResourceArticlePageProps) {
  const article = getResourceBySlug(params.slug);
  if (!article) {
    notFound();
  }

  const canonicalUrl = getCanonicalUrl(`/resources/${article.slug}`);
  const primaryTool = TOOLS.find((t) => t.slug === article.primaryToolSlug);
  const relatedTools = article.relatedToolSlugs
    .map((slug) => TOOLS.find((t) => t.slug === slug))
    .filter((t): t is NonNullable<typeof t> => Boolean(t));

  const jsonLd = [
    {
      "@context": "https://schema.org",
      "@type": "Article",
      headline: article.title,
      description: article.metaDescription,
      datePublished: article.publishedAt,
      dateModified: article.updatedAt,
      mainEntityOfPage: canonicalUrl,
      publisher: {
        "@type": "Organization",
        name: "PDFNext",
        url: getCanonicalUrl("/"),
        logo: {
          "@type": "ImageObject",
          url: getCanonicalUrl("/brand/pdfnext-icon.svg"),
        },
      },
    },
    {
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
        {
          "@type": "ListItem",
          position: 3,
          name: article.title,
          item: canonicalUrl,
        },
      ],
    },
  ];

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-10 md:py-14 space-y-10">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

      <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-on-surface-variant flex-wrap">
        <Link href="/" className="hover:text-slate-900 dark:hover:text-white transition-colors">
          Home
        </Link>
        <ChevronRight className="size-3" />
        <Link href="/resources" className="hover:text-slate-900 dark:hover:text-white transition-colors">
          Resources
        </Link>
        <ChevronRight className="size-3" />
        <span className="text-slate-900 dark:text-white font-semibold">{article.title}</span>
      </nav>

      <article className="space-y-8">
        <header className="space-y-4 border-b border-slate-200/90 dark:border-white/[0.08] pb-8">
          <div className="flex flex-wrap items-center gap-3">
            <Badge variant="mono">{article.category}</Badge>
            <span className="inline-flex items-center gap-1 text-xs text-slate-500 dark:text-slate-400">
              <Clock className="size-3.5" />
              {article.readingTime}
            </span>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              Updated {article.updatedAt}
            </span>
          </div>

          <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 dark:text-white">
            {article.title}
          </h1>

          <p className="text-sm sm:text-base text-slate-600 dark:text-on-surface-variant leading-relaxed">
            {article.summary}
          </p>

          {primaryTool && (
            <div className="pt-2">
              <Link
                href={`/tools/${primaryTool.slug}`}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0866D9] hover:bg-blue-700 text-white text-xs sm:text-sm font-semibold transition-colors"
              >
                <Wrench className="size-4" />
                <span>Try {primaryTool.name} Online</span>
                <ArrowRight className="size-4" />
              </Link>
            </div>
          )}
        </header>

        <div className="space-y-8">
          {article.sections.map((section, idx) => (
            <section key={idx} className="space-y-3">
              <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                {section.heading}
              </h2>
              {section.paragraphs.map((p, pIdx) => (
                <p
                  key={pIdx}
                  className="text-sm sm:text-[15px] text-slate-700 dark:text-slate-300 leading-relaxed"
                >
                  {p}
                </p>
              ))}
              {section.bullets && section.bullets.length > 0 && (
                <ul className="list-disc pl-5 space-y-2 text-sm sm:text-[15px] text-slate-700 dark:text-slate-300">
                  {section.bullets.map((b, bIdx) => (
                    <li key={bIdx} className="leading-relaxed">
                      {b}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          ))}
        </div>
      </article>

      {relatedTools.length > 0 && (
        <aside className="rounded-2xl border border-slate-200/90 dark:border-white/[0.08] bg-white dark:bg-surface-container-lowest/90 p-6 space-y-4">
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">
            Related PDFNext Tools
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {relatedTools.map((tool) => (
              <Link
                key={tool.slug}
                href={`/tools/${tool.slug}`}
                className="rounded-xl border border-slate-200/80 dark:border-white/[0.08] p-4 hover:border-[#0866D9]/50 dark:hover:border-[#35B8FF]/50 transition-colors flex items-center justify-between gap-3"
              >
                <div>
                  <div className="text-sm font-semibold text-slate-900 dark:text-white">
                    {tool.name}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 line-clamp-1">
                    {tool.description}
                  </div>
                </div>
                <ArrowRight className="size-4 text-[#0866D9] dark:text-[#35B8FF] shrink-0" />
              </Link>
            ))}
          </div>
        </aside>
      )}
    </div>
  );
}
