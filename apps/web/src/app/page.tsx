import type { Metadata } from "next";
import Link from "next/link";
import {
  ChevronRight,
  ChevronDown,
  Shield,
  Laptop,
  TimerReset,
  Zap,
  Gauge,
  Globe,
  UserX,
  MonitorSmartphone,
} from "lucide-react";
import { ToolsExplorer } from "@/components/home/ToolsExplorer";
import { HomeConversionSections } from "@/components/home/HomeConversionSections";
import { HomeFaqSection } from "@/components/faq/HomeFaqSection";
import { TOOLS } from "@/config/tools";
import { getCanonicalUrl } from "@/config/seo";

export const metadata: Metadata = {
  title: "Free Online PDF Tools – Edit, Convert & Compress PDF | PDFNext",
  description:
    "Edit, convert, merge, split and compress PDF files online with PDFNext. Access free browser-based PDF tools, document converters and Pro productivity features.",
  alternates: {
    canonical: getCanonicalUrl("/"),
  },
  openGraph: {
    title: "Free Online PDF Tools – Edit, Convert & Compress PDF | PDFNext",
    description:
      "Edit, convert, merge, split and compress PDF files online with PDFNext. Explore 23+ document productivity tools in one place.",
    url: getCanonicalUrl("/"),
    siteName: "PDFNext",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "Free Online PDF Tools – Edit, Convert & Compress PDF | PDFNext",
    description:
      "Edit, convert, merge, split and compress PDF files online with PDFNext.",
  },
};

export default function HomePage() {
  const homeJsonLd = [
    {
      "@context": "https://schema.org",
      "@type": "Organization",
      name: "PDFNext",
      url: getCanonicalUrl("/"),
      logo: getCanonicalUrl("/brand/pdfnext-icon.svg"),
      parentOrganization: {
        "@type": "Organization",
        name: "Barak Websoft",
        url: "https://barakwebsoft.com",
      },
      sameAs: ["https://github.com/rakibulariyan"],
    },
    {
      "@context": "https://schema.org",
      "@type": "WebSite",
      name: "PDFNext",
      url: getCanonicalUrl("/"),
      description:
        "PDFNext is an all-in-one online PDF productivity platform that helps users edit, convert, compress, merge, split, organize, sign, and manage PDF documents.",
    },
  ];

  return (
    <div className="flex flex-col w-full">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(homeJsonLd) }}
      />
      {/* Hero Section */}
      <section className="w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 pb-10 sm:pt-12 sm:pb-16 lg:pt-20 lg:pb-24">
        <div className="max-w-3xl mx-auto py-4 sm:py-12 lg:py-16 flex flex-col items-center text-center">
          <h1 className="text-3xl sm:text-5xl lg:text-6xl font-bold tracking-tight text-[#111827] dark:text-white leading-[1.12]">
            Everything You Need to Work with PDF Documents
          </h1>
          <p className="mt-3 sm:mt-4 text-base sm:text-2xl font-medium text-[#0866D9] dark:text-[#35B8FF] tracking-tight">
            Your Documents. Smarter. Faster.
          </p>
          <div className="mt-6 sm:mt-8 w-full sm:w-auto flex flex-col items-center gap-3">
            <Link
              href="/tools/edit-pdf"
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 sm:px-7 py-3.5 rounded-lg bg-[#0866D9] hover:bg-blue-700 dark:bg-[#0866D9] dark:hover:bg-blue-500 text-white font-semibold text-sm sm:text-base shadow-glow-blue dark:border dark:border-blue-400/40 transition-all hover:scale-[1.02] active:scale-[0.98]"
            >
              <span>Edit a PDF File — It&apos;s Free</span>
              <ChevronRight className="size-5" />
            </Link>
            <Link
              href="#tools-explorer"
              className="inline-flex items-center gap-1 text-xs sm:text-sm text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 transition-colors mt-1"
            >
              <span>or choose one of our {TOOLS.length} PDF tools</span>
              <ChevronDown className="size-[18px]" />
            </Link>
          </div>
        </div>
      </section>

      {/* Precision Tools Explorer Section */}
      <ToolsExplorer />

      {/* Dedicated Convert to PDF & Convert from PDF Sections */}
      <HomeConversionSections />

      {/* Privacy & Security Architecture Section */}
      <section
        id="privacy-architecture"
        className="w-full bg-white/70 dark:bg-surface-dim/50 border-y border-slate-200/80 dark:border-white/[0.08] py-12 sm:py-20 relative scroll-mt-20"
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col gap-8 sm:gap-12">
          <div className="flex flex-col gap-2.5 sm:gap-3 max-w-2xl">
            <div className="inline-flex items-center gap-2 text-xs font-mono font-semibold text-emerald-700 dark:text-emerald-400 uppercase tracking-wider">
              <Shield className="size-4" />
              <span>Privacy &amp; Security Architecture</span>
            </div>
            <h2 className="text-2xl sm:text-4xl font-bold tracking-tight text-slate-900 dark:text-white">
              Your documents. Your privacy. Your control.
            </h2>
            <p className="text-sm sm:text-base text-slate-600 dark:text-on-surface-variant leading-relaxed">
              We built PDFNext from the ground up to never compromise user data. Browser tools process right on your machine, and server jobs auto-purge after 60 minutes.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-6">
            {/* Bento Card 1 */}
            <div className="group bg-white dark:bg-surface-container-lowest/90 hover:bg-slate-50/50 dark:hover:bg-surface-container-low border border-slate-200 dark:border-white/[0.08] hover:border-blue-300 dark:hover:border-blue-500/30 rounded-2xl p-5 sm:p-6 shadow-card-elevation hover:shadow-card-elevation-hover dark:shadow-sm transition-all duration-300 flex flex-col gap-4 sm:gap-5">
              <div className="bg-slate-50 dark:bg-surface-container-high/60 border border-slate-100 dark:border-white/5 rounded-xl p-3.5 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-lg bg-blue-100/70 dark:bg-blue-500/20 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
                    <Laptop className="size-[18px]" />
                  </div>
                  <span className="text-xs font-mono text-slate-800 dark:text-slate-200 font-semibold">
                    Browser Sandbox
                  </span>
                </div>
                <span className="font-mono text-[11px] font-bold text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/20 px-2 py-0.5 rounded-full whitespace-nowrap">
                  0 KB Uploaded
                </span>
              </div>
              <div className="flex flex-col gap-1.5">
                <h3 className="text-base font-bold text-slate-900 dark:text-white group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors">
                  Local-first processing
                </h3>
                <p className="text-xs text-slate-600 dark:text-on-surface-variant leading-relaxed">
                  Files stay strictly on your device whenever supported, executing within your browser memory runtime without server transfer.
                </p>
              </div>
            </div>

            {/* Bento Card 2 */}
            <div className="group bg-white dark:bg-surface-container-lowest/90 hover:bg-slate-50/50 dark:hover:bg-surface-container-low border border-slate-200 dark:border-white/[0.08] hover:border-cyan-300 dark:hover:border-cyan-500/30 rounded-2xl p-5 sm:p-6 shadow-card-elevation hover:shadow-card-elevation-hover dark:shadow-sm transition-all duration-300 flex flex-col gap-4 sm:gap-5">
              <div className="bg-slate-50 dark:bg-surface-container-high/60 border border-slate-100 dark:border-white/5 rounded-xl p-3.5 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-lg bg-cyan-100/70 dark:bg-cyan-500/20 text-cyan-700 dark:text-cyan-400 flex items-center justify-center shrink-0">
                    <TimerReset className="size-[18px]" />
                  </div>
                  <span className="text-xs font-mono text-slate-800 dark:text-slate-200 font-semibold">
                    Auto-Purge Timer
                  </span>
                </div>
                <span className="font-mono text-[11px] font-bold text-cyan-700 dark:text-cyan-400 bg-cyan-50 dark:bg-cyan-500/10 border border-cyan-200 dark:border-cyan-500/20 px-2 py-0.5 rounded-full whitespace-nowrap">
                  60 Min TTL
                </span>
              </div>
              <div className="flex flex-col gap-1.5">
                <h3 className="text-base font-bold text-slate-900 dark:text-white group-hover:text-cyan-600 dark:group-hover:text-cyan-400 transition-colors">
                  Secure server processing
                </h3>
                <p className="text-xs text-slate-600 dark:text-on-surface-variant leading-relaxed">
                  When server-grade compression or encryption is requested, isolated temporary files auto-purge after 60 minutes with encrypted TLS transit.
                </p>
              </div>
            </div>

            {/* Bento Card 3 */}
            <div className="group bg-white dark:bg-surface-container-lowest/90 hover:bg-slate-50/50 dark:hover:bg-surface-container-low border border-slate-200 dark:border-white/[0.08] hover:border-purple-300 dark:hover:border-purple-500/30 rounded-2xl p-5 sm:p-6 shadow-card-elevation hover:shadow-card-elevation-hover dark:shadow-sm transition-all duration-300 flex flex-col gap-4 sm:gap-5">
              <div className="bg-slate-50 dark:bg-surface-container-high/60 border border-slate-100 dark:border-white/5 rounded-xl p-3.5 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-lg bg-purple-100/70 dark:bg-purple-500/20 text-purple-600 dark:text-purple-400 flex items-center justify-center shrink-0">
                    <Zap className="size-[18px]" />
                  </div>
                  <span className="text-xs font-mono text-slate-800 dark:text-slate-200 font-semibold">
                    Instant Session
                  </span>
                </div>
                <span className="font-mono text-[11px] font-bold text-purple-700 dark:text-purple-400 bg-purple-50 dark:bg-purple-500/10 border border-purple-200 dark:border-purple-500/20 px-2 py-0.5 rounded-full whitespace-nowrap">
                  No Sign-Up
                </span>
              </div>
              <div className="flex flex-col gap-1.5">
                <h3 className="text-base font-bold text-slate-900 dark:text-white group-hover:text-purple-600 dark:group-hover:text-purple-400 transition-colors">
                  No account required
                </h3>
                <p className="text-xs text-slate-600 dark:text-on-surface-variant leading-relaxed">
                  Access the full precision PDF toolkit with zero barriers. No credit cards, no login hurdles, and no unnecessary friction.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Engineered for Speed Bento Grid */}
      <section className="w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-20">
        <div className="flex flex-col gap-8 sm:gap-10">
          <div className="flex flex-col gap-2">
            <span className="text-xs font-mono uppercase tracking-wider text-blue-700 dark:text-blue-400 font-semibold">
              Engineered for Speed
            </span>
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
              Built for modern document workflows
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-6 gap-4 sm:gap-5">
            {/* Large Card 1 */}
            <div className="md:col-span-3 bg-white dark:bg-surface-container-lowest/90 border border-slate-200 dark:border-white/[0.08] hover:border-blue-400 dark:hover:border-white/20 rounded-2xl p-6 sm:p-7 shadow-card-elevation hover:shadow-card-elevation-hover dark:shadow-sm flex flex-col justify-between gap-5 sm:gap-6 transition-all">
              <div className="flex items-center justify-between">
                <div className="w-11 h-11 rounded-xl bg-blue-50 dark:bg-blue-500/10 border border-blue-100 dark:border-blue-500/20 text-blue-600 dark:text-blue-400 flex items-center justify-center shadow-xs">
                  <Gauge className="size-6" />
                </div>
                <svg
                  className="w-32 h-9 text-blue-600 dark:text-blue-400 drop-shadow-[0_2px_8px_rgba(37,99,235,0.3)] dark:drop-shadow-[0_0_8px_rgba(59,130,246,0.6)]"
                  fill="none"
                  viewBox="0 0 120 32"
                  xmlns="http://www.w3.org/2000/svg"
                  aria-hidden="true"
                >
                  <path
                    d="M2 28L24 22L46 24L68 12L90 15L118 4"
                    stroke="currentColor"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth="2.5"
                  />
                </svg>
              </div>
              <div>
                <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                  Fast PDF processing
                </h3>
                <p className="text-xs sm:text-sm text-slate-600 dark:text-on-surface-variant mt-1.5 leading-relaxed">
                  Near-instantaneous document manipulation powered by in-browser PDF engines and isolated worker pipelines.
                </p>
              </div>
            </div>

            {/* Large Card 2 */}
            <div className="md:col-span-3 bg-white dark:bg-surface-container-lowest/90 border border-slate-200 dark:border-white/[0.08] hover:border-cyan-400 dark:hover:border-white/20 rounded-2xl p-6 sm:p-7 shadow-card-elevation hover:shadow-card-elevation-hover dark:shadow-sm flex flex-col justify-between gap-5 sm:gap-6 transition-all">
              <div className="w-11 h-11 rounded-xl bg-cyan-50 dark:bg-cyan-500/10 border border-cyan-100 dark:border-cyan-500/20 text-cyan-700 dark:text-cyan-400 flex items-center justify-center shadow-xs">
                <Globe className="size-6" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                  Browser-based document operations
                </h3>
                <p className="text-xs sm:text-sm text-slate-600 dark:text-on-surface-variant mt-1.5 leading-relaxed">
                  Run complex merges, page splits, and rotation transforms right inside your browser window without bloated native software.
                </p>
              </div>
            </div>

            {/* Small Bento 1 */}
            <div className="md:col-span-2 bg-white dark:bg-surface-container-lowest/90 border border-slate-200 dark:border-white/[0.08] hover:border-purple-300 dark:hover:border-white/20 rounded-2xl p-5 sm:p-6 shadow-card-elevation hover:shadow-card-elevation-hover dark:shadow-sm flex flex-col gap-3 transition-all">
              <div className="w-10 h-10 rounded-xl bg-purple-50 dark:bg-purple-500/10 border border-purple-100 dark:border-purple-500/20 text-purple-600 dark:text-purple-400 flex items-center justify-center shadow-xs">
                <Shield className="size-[22px]" />
              </div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Secure document handling
              </h3>
              <p className="text-xs text-slate-600 dark:text-on-surface-variant leading-relaxed">
                Strict zero-retention policies and client-side processing primitives protect your data.
              </p>
            </div>

            {/* Small Bento 2 */}
            <div className="md:col-span-2 bg-white dark:bg-surface-container-lowest/90 border border-slate-200 dark:border-white/[0.08] hover:border-emerald-300 dark:hover:border-white/20 rounded-2xl p-5 sm:p-6 shadow-card-elevation hover:shadow-card-elevation-hover dark:shadow-sm flex flex-col gap-3 transition-all">
              <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-100 dark:border-emerald-500/20 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shadow-xs">
                <UserX className="size-[22px]" />
              </div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                No unnecessary registration
              </h3>
              <p className="text-xs text-slate-600 dark:text-on-surface-variant leading-relaxed">
                Start working on your PDFs immediately without setting passwords or sharing your email.
              </p>
            </div>

            {/* Small Bento 3 */}
            <div className="md:col-span-2 bg-white dark:bg-surface-container-lowest/90 border border-slate-200 dark:border-white/[0.08] hover:border-blue-300 dark:hover:border-white/20 rounded-2xl p-5 sm:p-6 shadow-card-elevation hover:shadow-card-elevation-hover dark:shadow-sm flex flex-col gap-3 transition-all">
              <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-500/10 border border-blue-100 dark:border-blue-500/20 text-blue-600 dark:text-blue-400 flex items-center justify-center shadow-xs">
                <MonitorSmartphone className="size-[22px]" />
              </div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Cross-device responsive
              </h3>
              <p className="text-xs text-slate-600 dark:text-on-surface-variant leading-relaxed">
                Consistent, high-precision visual tool experience across desktop workstations, tablets, and phones.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Educational Guides CTA Strip */}
      <section className="w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-8">
        <div className="rounded-2xl border border-slate-200/90 dark:border-white/[0.08] bg-white/80 dark:bg-surface-container-lowest/90 p-6 sm:p-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white">
              Step-by-step PDF guides &amp; workflows
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-on-surface-variant">
              Learn how to edit PDFs, convert documents to Word or Excel, compress large files, and make scanned PDFs searchable.
            </p>
          </div>
          <Link
            href="/resources"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0866D9]/10 dark:bg-[#35B8FF]/10 text-[#0866D9] dark:text-[#35B8FF] font-semibold text-sm hover:bg-[#0866D9]/15 transition-colors shrink-0"
          >
            <span>Explore Guides</span>
            <ChevronRight className="size-4" />
          </Link>
        </div>
      </section>

      {/* Homepage FAQ Section (immediately above global footer) */}
      <HomeFaqSection />
    </div>
  );
}
