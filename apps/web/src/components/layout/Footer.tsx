import React from "react";
import Link from "next/link";
import { Layers, BadgeCheck, Mail, HelpCircle, Terminal } from "lucide-react";
import { cn } from "@/lib/utils";

interface FooterLinkProps {
  href: string;
  children: React.ReactNode;
  className?: string;
}

function FooterLink({ href, children, className }: FooterLinkProps) {
  return (
    <Link
      href={href}
      className={cn(
        "group relative inline-flex items-center text-xs font-normal text-[#161616] dark:text-slate-300 hover:text-[#2563EB] dark:hover:text-blue-400 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:ring-offset-2 dark:focus-visible:ring-offset-[#070A11] rounded-xs",
        className
      )}
    >
      <span className="relative pb-0.5">
        <span>{children}</span>
        <span
          aria-hidden="true"
          className="absolute bottom-0 left-0 right-0 h-[2px] bg-[#2563EB] dark:bg-blue-400 rounded-full origin-center scale-x-0 group-hover:scale-x-100 group-focus-visible:scale-x-100 transition-transform [transition-duration:250ms] ease-out motion-reduce:transition-none pointer-events-none"
        />
      </span>
    </Link>
  );
}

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
              Company
            </h3>
            <ul className="flex flex-col gap-2">
              <li>
                <FooterLink href="/">Home</FooterLink>
              </li>
              <li>
                <FooterLink href="/#privacy-architecture">About Us</FooterLink>
              </li>
              <li>
                <FooterLink href="/contact">Contact Us</FooterLink>
              </li>
              <li>
                <FooterLink href="/pricing">FAQ</FooterLink>
              </li>
            </ul>
          </div>

          <div className="flex flex-col gap-3">
            <h3 className="text-xs font-mono font-semibold uppercase tracking-wider text-slate-900 dark:text-slate-300">
              PDF Tools
            </h3>
            <ul className="flex flex-col gap-2">
              <li>
                <FooterLink href="/tools/merge-pdf">Merge PDF</FooterLink>
              </li>
              <li>
                <FooterLink href="/tools/split-pdf">Split PDF</FooterLink>
              </li>
              <li>
                <FooterLink href="/tools/compress-pdf">Compress PDF</FooterLink>
              </li>
              <li>
                <FooterLink href="/tools/jpg-to-pdf">Convert PDF</FooterLink>
              </li>
            </ul>
          </div>

          <div className="flex flex-col gap-3">
            <h3 className="text-xs font-mono font-semibold uppercase tracking-wider text-slate-900 dark:text-slate-300">
              Product
            </h3>
            <ul className="flex flex-col gap-2">
              <li>
                <FooterLink href="/#tools-explorer">All Tools</FooterLink>
              </li>
              <li>
                <FooterLink href="/pricing">Pricing Plans</FooterLink>
              </li>
              <li>
                <FooterLink href="/tools/edit-pdf">Edit &amp; Redact PDF</FooterLink>
              </li>
              <li>
                <FooterLink href="/health">System Health</FooterLink>
              </li>
            </ul>
          </div>

          <div className="flex flex-col gap-3">
            <h3 className="text-xs font-mono font-semibold uppercase tracking-wider text-slate-900 dark:text-slate-300">
              Legal
            </h3>
            <ul className="flex flex-col gap-2">
              <li>
                <FooterLink href="/privacy">Privacy Policy</FooterLink>
              </li>
              <li>
                <FooterLink href="/terms">Terms of Service</FooterLink>
              </li>
              <li>
                <FooterLink href="/refund">Refund Policy</FooterLink>
              </li>
            </ul>
            <div className="flex items-center gap-3 pt-2 text-slate-500 dark:text-slate-400">
              <Link
                aria-label="Support Email"
                href="/contact"
                className="hover:text-[#2563EB] dark:hover:text-blue-400 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] rounded-md"
              >
                <Mail className="size-[18px]" />
              </Link>
              <Link
                aria-label="Pricing & FAQ"
                href="/pricing"
                className="hover:text-[#2563EB] dark:hover:text-blue-400 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] rounded-md"
              >
                <HelpCircle className="size-[18px]" />
              </Link>
              <Link
                aria-label="System Health"
                href="/health"
                className="hover:text-[#2563EB] dark:hover:text-blue-400 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] rounded-md"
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
