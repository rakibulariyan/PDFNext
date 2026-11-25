import Link from "next/link";
import { Layers, BadgeCheck, Mail, HelpCircle, Terminal } from "lucide-react";

export function Footer() {
  return (
    <footer className="w-full bg-white dark:bg-[#070A11] border-t border-slate-200/90 dark:border-white/[0.08] py-16 relative z-10">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-6 gap-10 pb-12">
          <div className="lg:col-span-2 flex flex-col gap-4">
            <Link href="/" className="flex items-center gap-2.5 w-fit">
              <div className="w-8 h-8 rounded-lg bg-blue-600/10 dark:bg-blue-600/20 border border-blue-500/20 dark:border-blue-500/30 flex items-center justify-center text-blue-600 dark:text-blue-400">
                <Layers className="size-[18px]" />
              </div>
              <span className="font-bold text-lg text-slate-900 dark:text-white">
                PDFFlow
              </span>
            </Link>
            <p className="text-xs text-slate-600 dark:text-on-surface-variant max-w-xs leading-relaxed">
              Privacy-first online PDF tools engineered for speed, high precision, and zero-knowledge local browser processing.
            </p>
            <div className="inline-flex items-center gap-2 text-slate-700 dark:text-slate-300 font-mono text-xs mt-1">
              <BadgeCheck className="size-4 text-emerald-600 dark:text-emerald-400" />
              <span className="font-semibold text-emerald-700 dark:text-slate-300">
                100% Client-Side Ready
              </span>
            </div>
          </div>

          <div className="flex flex-col gap-3">
            <h3 className="text-xs font-mono font-semibold uppercase tracking-wider text-slate-900 dark:text-slate-300">
              PDF Tools
            </h3>
            <ul className="flex flex-col gap-2 text-xs text-slate-600 dark:text-on-surface-variant">
              <li>
                <Link
                  href="/tools/merge-pdf"
                  className="hover:text-blue-600 dark:hover:text-white transition-colors"
                >
                  Merge PDF
                </Link>
              </li>
              <li>
                <Link
                  href="/tools/split-pdf"
                  className="hover:text-blue-600 dark:hover:text-white transition-colors"
                >
                  Split PDF
                </Link>
              </li>
              <li>
                <Link
                  href="/tools/compress-pdf"
                  className="hover:text-blue-600 dark:hover:text-white transition-colors"
                >
                  Compress PDF
                </Link>
              </li>
              <li>
                <Link
                  href="/tools/jpg-to-pdf"
                  className="hover:text-blue-600 dark:hover:text-white transition-colors"
                >
                  Convert PDF
                </Link>
              </li>
            </ul>
          </div>

          <div className="flex flex-col gap-3">
            <h3 className="text-xs font-mono font-semibold uppercase tracking-wider text-slate-900 dark:text-slate-300">
              Product
            </h3>
            <ul className="flex flex-col gap-2 text-xs text-slate-600 dark:text-on-surface-variant">
              <li>
                <Link
                  href="/#tools-explorer"
                  className="hover:text-blue-600 dark:hover:text-white transition-colors"
                >
                  All Tools
                </Link>
              </li>
              <li>
                <Link
                  href="/pricing"
                  className="hover:text-blue-600 dark:hover:text-white transition-colors"
                >
                  Pricing Plans
                </Link>
              </li>
              <li>
                <Link
                  href="/tools/edit-pdf"
                  className="hover:text-blue-600 dark:hover:text-white transition-colors"
                >
                  Edit &amp; Redact PDF
                </Link>
              </li>
              <li>
                <Link
                  href="/health"
                  className="hover:text-blue-600 dark:hover:text-white transition-colors"
                >
                  System Health
                </Link>
              </li>
            </ul>
          </div>

          <div className="flex flex-col gap-3">
            <h3 className="text-xs font-mono font-semibold uppercase tracking-wider text-slate-900 dark:text-slate-300">
              Privacy &amp; Security
            </h3>
            <ul className="flex flex-col gap-2 text-xs text-slate-600 dark:text-on-surface-variant">
              <li>
                <Link
                  href="/#privacy-architecture"
                  className="hover:text-blue-600 dark:hover:text-white transition-colors"
                >
                  Local Architecture
                </Link>
              </li>
              <li>
                <Link
                  href="/tools/protect-pdf"
                  className="hover:text-blue-600 dark:hover:text-white transition-colors"
                >
                  AES-256 Encryption
                </Link>
              </li>
              <li>
                <Link
                  href="/refund"
                  className="hover:text-blue-600 dark:hover:text-white transition-colors"
                >
                  Refund Policy
                </Link>
              </li>
            </ul>
          </div>

          <div className="flex flex-col gap-3">
            <h3 className="text-xs font-mono font-semibold uppercase tracking-wider text-slate-900 dark:text-slate-300">
              Legal &amp; Support
            </h3>
            <ul className="flex flex-col gap-2 text-xs text-slate-600 dark:text-on-surface-variant">
              <li>
                <Link
                  href="/privacy"
                  className="hover:text-blue-600 dark:hover:text-white transition-colors"
                >
                  Privacy Policy
                </Link>
              </li>
              <li>
                <Link
                  href="/terms"
                  className="hover:text-blue-600 dark:hover:text-white transition-colors"
                >
                  Terms of Service
                </Link>
              </li>
              <li>
                <Link
                  href="/contact"
                  className="hover:text-blue-600 dark:hover:text-white transition-colors"
                >
                  Contact Support
                </Link>
              </li>
            </ul>
            <div className="flex items-center gap-3 pt-2 text-slate-500 dark:text-slate-400">
              <Link
                aria-label="Support Email"
                href="/contact"
                className="hover:text-blue-600 dark:hover:text-white transition-colors"
              >
                <Mail className="size-[18px]" />
              </Link>
              <Link
                aria-label="Pricing & FAQ"
                href="/pricing"
                className="hover:text-blue-600 dark:hover:text-white transition-colors"
              >
                <HelpCircle className="size-[18px]" />
              </Link>
              <Link
                aria-label="System Health"
                href="/health"
                className="hover:text-blue-600 dark:hover:text-white transition-colors"
              >
                <Terminal className="size-[18px]" />
              </Link>
            </div>
          </div>
        </div>

        <div className="pt-8 border-t border-slate-200 dark:border-white/[0.08] flex flex-col sm:flex-row items-center justify-between gap-4 text-xs font-mono text-slate-500 dark:text-slate-400">
          <span>© {new Date().getFullYear()} PDFFlow. All rights reserved.</span>
          <span className="text-slate-600 dark:text-slate-400 text-center sm:text-right">
            Files never leave your device. Processed locally in your browser memory.
          </span>
        </div>
      </div>
    </footer>
  );
}
