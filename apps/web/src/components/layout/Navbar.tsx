"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ShieldCheck, Layers, ArrowRight, User } from "lucide-react";
import { Button } from "@/components/ui/button";

export function Navbar() {
  const [isAuthenticated, setIsAuthenticated] = useState<boolean | null>(null);

  useEffect(() => {
    fetch("/api/v1/auth/me", { credentials: "include" })
      .then((res) => setIsAuthenticated(res.ok))
      .catch(() => setIsAuthenticated(false));
  }, []);

  return (
    <header className="sticky top-0 z-40 w-full border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
      <div className="container flex h-16 items-center justify-between">
        <div className="flex items-center gap-6">
          <Link href="/" className="flex items-center gap-2.5 group">
            <div className="flex size-9 items-center justify-center rounded-lg bg-primary text-primary-foreground font-bold shadow-sm transition-transform group-hover:scale-105">
              <Layers className="size-5" />
            </div>
            <div className="flex flex-col">
              <span className="font-bold text-lg leading-tight tracking-tight text-foreground flex items-center gap-1.5">
                PDFFlow
                <span className="text-[10px] uppercase font-semibold tracking-wider px-1.5 py-0.5 rounded bg-primary/10 text-primary">
                  Fast
                </span>
              </span>
            </div>
          </Link>

          <nav className="hidden md:flex items-center gap-5 text-sm font-medium">
            <Link
              href="/#tools"
              className="text-muted-foreground transition-colors hover:text-foreground"
            >
              All Tools
            </Link>
            <Link
              href="/tools/merge-pdf"
              className="text-muted-foreground transition-colors hover:text-foreground"
            >
              Merge PDF
            </Link>
            <Link
              href="/pricing"
              className="text-muted-foreground transition-colors hover:text-foreground"
            >
              Pricing
            </Link>
          </nav>
        </div>

        <div className="flex items-center gap-3">
          <div className="hidden sm:flex items-center gap-1.5 text-xs text-muted-foreground border rounded-full px-3 py-1 bg-muted/40">
            <ShieldCheck className="size-3.5 text-success" />
            <span>Zero-Upload Client Processing</span>
          </div>

          {isAuthenticated ? (
            <Button variant="outline" size="sm" asChild>
              <Link href="/account" className="flex items-center gap-1.5">
                <User className="size-3.5" />
                <span>Account</span>
              </Link>
            </Button>
          ) : (
            <Button variant="outline" size="sm" asChild>
              <Link href="/login">Sign In</Link>
            </Button>
          )}

          <Button size="sm" asChild>
            <Link href="/#tools">
              Get Started
              <ArrowRight className="size-3.5 ml-1" />
            </Link>
          </Button>
        </div>
      </div>
    </header>
  );
}
