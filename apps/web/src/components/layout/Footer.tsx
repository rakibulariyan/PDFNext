import Link from "next/link";
import { Shield, Lock, Cpu, Heart } from "lucide-react";
import { Separator } from "@/components/ui/separator";

export function Footer() {
  return (
    <footer className="border-t bg-muted/20">
      <div className="container py-12 md:py-16">
        <div className="grid grid-cols-1 gap-8 md:grid-cols-4 lg:grid-cols-5">
          <div className="md:col-span-2">
            <div className="flex items-center gap-2 mb-3">
              <div className="flex size-7 items-center justify-center rounded-md bg-primary text-primary-foreground font-bold text-xs">
                PF
              </div>
              <span className="font-bold text-base tracking-tight">PDFFlow</span>
            </div>
            <p className="text-sm text-muted-foreground max-w-sm mb-4">
              A modern, privacy-honest PDF toolkit. Client-capable operations run
              100% in your browser. Server jobs are isolated, encrypted, and
              automatically scrubbed.
            </p>
            <div className="flex items-center gap-4 text-xs text-muted-foreground">
              <span className="flex items-center gap-1">
                <Shield className="size-3.5 text-success" /> Honest Privacy
              </span>
              <span className="flex items-center gap-1">
                <Lock className="size-3.5 text-primary" /> End-to-End Safe
              </span>
              <span className="flex items-center gap-1">
                <Cpu className="size-3.5 text-foreground" /> No Docker MVP
              </span>
            </div>
          </div>

          <div>
            <h4 className="text-xs font-semibold uppercase tracking-wider text-foreground mb-3">
              Core Tools
            </h4>
            <ul className="space-y-2 text-sm text-muted-foreground">
              <li>
                <Link href="/tools/merge-pdf" className="hover:text-foreground transition-colors">
                  Merge PDF
                </Link>
              </li>
              <li>
                <Link href="/tools/split-pdf" className="hover:text-foreground transition-colors">
                  Split PDF
                </Link>
              </li>
              <li>
                <Link href="/tools/compress-pdf" className="hover:text-foreground transition-colors">
                  Compress PDF
                </Link>
              </li>
              <li>
                <Link href="/tools/protect-pdf" className="hover:text-foreground transition-colors">
                  Protect PDF
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h4 className="text-xs font-semibold uppercase tracking-wider text-foreground mb-3">
              Platform
            </h4>
            <ul className="space-y-2 text-sm text-muted-foreground">
              <li>
                <Link href="/pricing" className="hover:text-foreground transition-colors">
                  Pricing & Plans
                </Link>
              </li>
              <li>
                <Link href="/health" className="hover:text-foreground transition-colors">
                  System Health
                </Link>
              </li>
              <li>
                <Link href="/privacy" className="hover:text-foreground transition-colors">
                  Privacy Policy
                </Link>
              </li>
              <li>
                <Link href="/terms" className="hover:text-foreground transition-colors">
                  Terms of Service
                </Link>
              </li>
              <li>
                <Link href="/refund" className="hover:text-foreground transition-colors">
                  Refund Policy
                </Link>
              </li>
              <li>
                <Link href="/contact" className="hover:text-foreground transition-colors">
                  Contact & Support
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h4 className="text-xs font-semibold uppercase tracking-wider text-foreground mb-3">
              Retention Policy
            </h4>
            <p className="text-xs text-muted-foreground leading-relaxed">
              Browser tools process locally on your hardware. For server tools,
              guest documents are automatically expunged after a maximum of 60 minutes.
            </p>
          </div>
        </div>

        <Separator className="my-8" />

        <div className="flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-muted-foreground">
          <p>© {new Date().getFullYear()} PDFFlow. All rights reserved.</p>
          <p className="flex items-center gap-1">
            Engineered for high performance and honest privacy.
          </p>
        </div>
      </div>
    </footer>
  );
}
