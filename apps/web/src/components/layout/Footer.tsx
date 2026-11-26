import React from "react";
import Link from "next/link";
import { Layers, BadgeCheck } from "lucide-react";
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
        "group relative inline-flex items-center text-[15px] sm:text-[16px] font-normal sm:font-medium text-[#161616] dark:text-slate-300 hover:text-[#2563EB] dark:hover:text-blue-400 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:ring-offset-2 dark:focus-visible:ring-offset-[#070A11] rounded-xs",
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
    <footer className="w-full bg-white dark:bg-[#070A11] border-t border-slate-200/90 dark:border-white/[0.08] pt-12 sm:pt-14 pb-0 relative z-10">
      <div className="w-full px-5 sm:px-8 md:px-10 lg:px-12 xl:px-16">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-10 lg:gap-8 xl:gap-12 pb-10 sm:pb-12">
          {/* Brand Section */}
          <div className="lg:col-span-4 flex flex-col gap-4">
            <Link href="/" className="flex items-center gap-2.5 w-fit">
              <div className="w-9 h-9 rounded-xl bg-blue-600/10 dark:bg-blue-600/20 border border-blue-500/20 dark:border-blue-500/30 flex items-center justify-center text-blue-600 dark:text-blue-400">
                <Layers className="size-5" />
              </div>
              <span className="font-bold text-xl sm:text-2xl tracking-tight text-slate-900 dark:text-white">
                PDFFlow
              </span>
            </Link>
            <p className="text-[15px] text-slate-600 dark:text-on-surface-variant max-w-sm sm:max-w-md leading-relaxed">
              Privacy-first online PDF tools engineered for speed, high precision, and zero-knowledge local browser processing.
            </p>
            <div className="inline-flex items-center gap-2 text-slate-700 dark:text-slate-300 font-mono text-xs sm:text-[13px] mt-1">
              <BadgeCheck className="size-4 text-emerald-600 dark:text-emerald-400" />
              <span className="font-semibold text-emerald-700 dark:text-slate-300">
                100% Client-Side Ready
              </span>
            </div>
          </div>

          {/* Company Column */}
          <div className="lg:col-span-2 flex flex-col gap-3.5">
            <h3 className="text-[14px] sm:text-[15px] font-mono font-semibold uppercase tracking-wider text-slate-900 dark:text-slate-200">
              Company
            </h3>
            <ul className="flex flex-col gap-2.5">
              <li>
                <FooterLink href="/">Home</FooterLink>
              </li>
              <li>
                <FooterLink href="/about">About Us</FooterLink>
              </li>
              <li>
                <FooterLink href="/contact">Contact Us</FooterLink>
              </li>
              <li>
                <FooterLink href="/faq">FAQ</FooterLink>
              </li>
            </ul>
          </div>

          {/* PDF Tools Column */}
          <div className="lg:col-span-2 flex flex-col gap-3.5">
            <h3 className="text-[14px] sm:text-[15px] font-mono font-semibold uppercase tracking-wider text-slate-900 dark:text-slate-200">
              PDF Tools
            </h3>
            <ul className="flex flex-col gap-2.5">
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

          {/* Product Column */}
          <div className="lg:col-span-2 flex flex-col gap-3.5">
            <h3 className="text-[14px] sm:text-[15px] font-mono font-semibold uppercase tracking-wider text-slate-900 dark:text-slate-200">
              Product
            </h3>
            <ul className="flex flex-col gap-2.5">
              <li>
                <FooterLink href="/#tools-explorer">All Tools</FooterLink>
              </li>
              <li>
                <FooterLink href="/pricing">Pricing Plans</FooterLink>
              </li>
              <li>
                <FooterLink href="/tools/edit-pdf">Edit &amp; Redact PDF</FooterLink>
              </li>
            </ul>
          </div>

          {/* Legal Column */}
          <div className="lg:col-span-2 flex flex-col gap-3.5">
            <h3 className="text-[14px] sm:text-[15px] font-mono font-semibold uppercase tracking-wider text-slate-900 dark:text-slate-200">
              Legal
            </h3>
            <ul className="flex flex-col gap-2.5">
              <li>
                <FooterLink href="/privacy-policy">Privacy Policy</FooterLink>
              </li>
              <li>
                <FooterLink href="/terms-of-service">Terms of Service</FooterLink>
              </li>
              <li>
                <FooterLink href="/refund-policy">Refund Policy</FooterLink>
              </li>
            </ul>
          </div>
        </div>

        {/* Copyright Section */}
        <div className="py-4 sm:py-5 border-t border-slate-200 dark:border-white/[0.08] flex items-center text-[13px] sm:text-[14px] font-mono text-slate-500 dark:text-slate-400">
          <span>© {new Date().getFullYear()} PDFFlow. All rights reserved.</span>
        </div>
      </div>
    </footer>
  );
}
