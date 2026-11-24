import Link from "next/link";
import { Shield, Lock } from "lucide-react";
import { Separator } from "@/components/ui/separator";

export function Footer() {
  return (
    <footer className="border-t bg-muted/20">
      <div className="container py-12 md:py-14">
        <div className="grid grid-cols-1 gap-8 md:grid-cols-4 lg:grid-cols-5">
          <div className="md:col-span-2 space-y-3">
            <div className="flex items-center gap-2">
              <div className="flex size-6 items-center justify-center rounded-md bg-primary text-primary-foreground font-semibold text-xs">
                PF
              </div>
              <span className="font-semibold text-sm tracking-tight text-foreground">PDFFlow</span>
            </div>
            <p className="text-xs text-muted-foreground max-w-sm leading-relaxed">
              Fast, privacy-focused PDF tools. Client-side operations run entirely
              in your browser memory. Server jobs are cryptographically isolated and automatically deleted after 60 minutes.
            </p>
            <div className="flex items-center gap-4 text-xs text-muted-foreground pt-1">
              <span className="flex items-center gap-1.5">
                <Shield className="size-3.5 text-success" />
                <span>Local browser sandbox</span>
              </span>
              <span className="flex items-center gap-1.5">
                <Lock className="size-3.5 text-muted-foreground" />
                <span>Automatic file cleanup</span>
              </span>
            </div>
          </div>

          <div>
            <h4 className="text-xs font-semibold text-foreground mb-3">
              Core tools
            </h4>
            <ul className="space-y-2 text-xs text-muted-foreground">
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
                <Link href="/tools/edit-pdf" className="hover:text-foreground transition-colors">
                  Edit PDF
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
            <h4 className="text-xs font-semibold text-foreground mb-3">
              Platform
            </h4>
            <ul className="space-y-2 text-xs text-muted-foreground">
              <li>
                <Link href="/pricing" className="hover:text-foreground transition-colors">
                  Pricing & plans
                </Link>
              </li>
              <li>
                <Link href="/health" className="hover:text-foreground transition-colors">
                  System health
                </Link>
              </li>
              <li>
                <Link href="/privacy" className="hover:text-foreground transition-colors">
                  Privacy policy
                </Link>
              </li>
              <li>
                <Link href="/terms" className="hover:text-foreground transition-colors">
                  Terms of service
                </Link>
              </li>
              <li>
                <Link href="/refund" className="hover:text-foreground transition-colors">
                  Refund policy
                </Link>
              </li>
              <li>
                <Link href="/contact" className="hover:text-foreground transition-colors">
                  Contact & support
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h4 className="text-xs font-semibold text-foreground mb-3">
              Data retention
            </h4>
            <p className="text-xs text-muted-foreground leading-relaxed">
              Browser operations process locally on your hardware. For server tools, temporary processing files are expunged from disk within 60 minutes.
            </p>
          </div>
        </div>

        <Separator className="my-8" />

        <div className="flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-muted-foreground">
          <p>© {new Date().getFullYear()} PDFFlow. All rights reserved.</p>
          <p>
            Precision document processing and local privacy.
          </p>
        </div>
      </div>
    </footer>
  );
}
