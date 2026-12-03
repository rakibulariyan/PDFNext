import Link from "next/link";
import { CheckCircle2, ArrowRight, ShieldCheck, Laptop, Server } from "lucide-react";
import { TOOLS, type ToolDefinition } from "@/config/tools";
import type { ToolSeoProfile } from "@/config/seo";

interface ToolSeoContentProps {
  tool: ToolDefinition;
  seo: ToolSeoProfile;
}

export function ToolSeoContent({ tool, seo }: ToolSeoContentProps) {
  const relatedTools = seo.relatedSlugs
    .map((slug) => TOOLS.find((t) => t.slug === slug))
    .filter((t): t is ToolDefinition => Boolean(t));

  const isBrowser = tool.mode === "browser";

  return (
    <div className="mt-8 pt-10 border-t border-slate-200/90 dark:border-white/[0.08] space-y-12">
      {/* Overview & How It Works */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-7 space-y-4">
          <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-[#161616] dark:text-white">
            What {tool.name} Does &amp; How It Works
          </h2>
          <p className="text-sm sm:text-[15px] text-slate-600 dark:text-on-surface-variant leading-relaxed">
            {seo.intro}
          </p>
          <p className="text-sm sm:text-[15px] text-slate-600 dark:text-on-surface-variant leading-relaxed">
            {seo.howItWorks}
          </p>
        </div>

        {/* Processing & Limits Fact Card */}
        <aside className="lg:col-span-5 rounded-2xl border border-slate-200/90 dark:border-white/[0.08] bg-white dark:bg-surface-container-lowest/90 p-5 sm:p-6 shadow-xs space-y-4">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-blue-50 dark:bg-blue-500/15 border border-blue-100 dark:border-blue-500/20 text-[#2563EB] dark:text-blue-400 flex items-center justify-center shrink-0">
              {isBrowser ? <Laptop className="size-4" /> : <Server className="size-4" />}
            </div>
            <div>
              <h3 className="text-sm font-bold text-[#161616] dark:text-white">
                {isBrowser ? "Local Browser Processing" : "Isolated Server Processing"}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {isBrowser ? "0 KB uploaded to servers" : "Encrypted HTTPS + auto-purge"}
              </p>
            </div>
          </div>

          <dl className="grid grid-cols-2 gap-3 pt-2 border-t border-slate-100 dark:border-white/[0.06] text-xs">
            <div>
              <dt className="text-slate-500 dark:text-slate-400">Max File Size</dt>
              <dd className="font-semibold text-[#161616] dark:text-white mt-0.5">
                {isBrowser ? `${tool.maxSizeMB} MB` : `${tool.maxSizeMB} MB Free / 200 MB Pro`}
              </dd>
            </div>
            <div>
              <dt className="text-slate-500 dark:text-slate-400">Files Per Batch</dt>
              <dd className="font-semibold text-[#161616] dark:text-white mt-0.5">
                {tool.maxFiles === 1 ? "1 file" : `Up to ${tool.maxFiles} files`}
              </dd>
            </div>
            <div>
              <dt className="text-slate-500 dark:text-slate-400">Account Required</dt>
              <dd className="font-semibold text-[#161616] dark:text-white mt-0.5">
                No (Guest-first)
              </dd>
            </div>
            <div>
              <dt className="text-slate-500 dark:text-slate-400">Retention</dt>
              <dd className="font-semibold text-[#161616] dark:text-white mt-0.5">
                {isBrowser ? "Device only" : "60 min (24h Pro)"}
              </dd>
            </div>
          </dl>

          <div className="pt-2 border-t border-slate-100 dark:border-white/[0.06] flex items-center justify-between text-xs">
            <span className="inline-flex items-center gap-1.5 text-emerald-700 dark:text-emerald-400 font-medium">
              <ShieldCheck className="size-3.5" />
              Privacy-first architecture
            </span>
            <Link href="/privacy-policy" className="text-[#2563EB] dark:text-blue-400 hover:underline font-medium">
              Privacy Policy
            </Link>
          </div>
        </aside>
      </section>

      {/* Step-by-Step Instructions */}
      <section className="space-y-5">
        <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-[#161616] dark:text-white">
          How to Use {tool.name}
        </h2>
        <ol className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {seo.steps.map((step, index) => (
            <li
              key={index}
              className="rounded-2xl border border-slate-200/90 dark:border-white/[0.08] bg-white dark:bg-surface-container-lowest/90 p-5 space-y-2.5 shadow-xs"
            >
              <span className="inline-flex items-center justify-center w-7 h-7 rounded-lg bg-blue-50 dark:bg-blue-500/15 text-[#2563EB] dark:text-blue-400 font-mono text-xs font-bold">
                {index + 1}
              </span>
              <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                {step}
              </p>
            </li>
          ))}
        </ol>
      </section>

      {/* Key Features & Common Use Cases */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="rounded-2xl border border-slate-200/90 dark:border-white/[0.08] bg-white dark:bg-surface-container-lowest/90 p-6 space-y-4 shadow-xs">
          <h2 className="text-lg sm:text-xl font-bold text-[#161616] dark:text-white">
            Key Features &amp; Capabilities
          </h2>
          <ul className="space-y-2.5 text-sm text-slate-600 dark:text-on-surface-variant">
            {seo.features.map((feat, idx) => (
              <li key={idx} className="flex items-start gap-2.5">
                <CheckCircle2 className="size-4 text-[#2563EB] dark:text-blue-400 shrink-0 mt-0.5" />
                <span>{feat}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="rounded-2xl border border-slate-200/90 dark:border-white/[0.08] bg-white dark:bg-surface-container-lowest/90 p-6 space-y-4 shadow-xs">
          <h2 className="text-lg sm:text-xl font-bold text-[#161616] dark:text-white">
            Common Use Cases
          </h2>
          <ul className="space-y-2.5 text-sm text-slate-600 dark:text-on-surface-variant">
            {seo.useCases.map((uc, idx) => (
              <li key={idx} className="flex items-start gap-2.5">
                <ArrowRight className="size-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                <span>{uc}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* Supported Formats & Limitations */}
      <section className="rounded-2xl border border-slate-200/90 dark:border-white/[0.08] bg-white dark:bg-surface-container-lowest/90 p-6 space-y-3 shadow-xs">
        <h2 className="text-lg sm:text-xl font-bold text-[#161616] dark:text-white">
          Supported Formats &amp; Processing Limitations
        </h2>
        <p className="text-xs sm:text-sm text-slate-600 dark:text-on-surface-variant leading-relaxed">
          {isBrowser
            ? `${tool.name} runs locally in your browser (up to ${tool.maxSizeMB} MB per file, ${tool.maxFiles === 1 ? "1 file at a time" : `up to ${tool.maxFiles} files per batch`}). Performance depends on your device memory, and password-protected or corrupted PDFs must be unlocked or repaired first.`
            : `${tool.name} runs in an isolated server worker (up to ${tool.maxSizeMB} MB on Free / 200 MB on Pro, ${tool.maxFiles === 1 ? "1 file per job" : `up to ${tool.maxFiles} files per batch`}). Complex layouts, custom embedded fonts, or scanned documents may require manual review after conversion, and temporary files auto-purge after 60 minutes.`}
        </p>
      </section>

      {/* Tool-Specific FAQs */}
      <section className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-[#161616] dark:text-white">
            {tool.name} Frequently Asked Questions
          </h2>
          <Link
            href="/faq"
            className="text-xs sm:text-sm font-semibold text-[#2563EB] dark:text-blue-400 hover:underline"
          >
            View all PDFNext FAQs
          </Link>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {seo.faqs.map((faq, idx) => (
            <div
              key={idx}
              className="rounded-2xl border border-slate-200/90 dark:border-white/[0.08] bg-white dark:bg-surface-container-lowest/90 p-5 space-y-2 shadow-xs"
            >
              <h3 className="text-sm font-bold text-[#161616] dark:text-white leading-snug">
                {faq.question}
              </h3>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-on-surface-variant leading-relaxed">
                {faq.answer}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Related PDF Tools */}
      {relatedTools.length > 0 && (
        <section className="space-y-4">
          <h2 className="text-lg sm:text-xl font-bold tracking-tight text-[#161616] dark:text-white">
            Related PDF Tools
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {relatedTools.map((rel) => (
              <Link
                key={rel.slug}
                href={`/tools/${rel.slug}`}
                className="group rounded-xl border border-slate-200/90 dark:border-white/[0.08] bg-white dark:bg-surface-container-lowest/90 hover:border-[#2563EB]/50 p-4 space-y-1.5 transition-all hover:-translate-y-0.5 shadow-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-bold text-[#161616] dark:text-white group-hover:text-[#2563EB] dark:group-hover:text-blue-400 transition-colors">
                    {rel.name}
                  </span>
                  <ArrowRight className="size-3.5 text-slate-400 group-hover:text-[#2563EB] transition-transform group-hover:translate-x-0.5" />
                </div>
                <p className="text-xs text-slate-600 dark:text-on-surface-variant line-clamp-2">
                  {rel.description}
                </p>
              </Link>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
