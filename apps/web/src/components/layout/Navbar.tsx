"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Layers, User } from "lucide-react";
import { Button } from "@/components/ui/button";

export function Navbar() {
  const [isAuthenticated, setIsAuthenticated] = useState<boolean | null>(null);

  useEffect(() => {
    fetch("/api/v1/auth/me", { credentials: "include" })
      .then((res) => setIsAuthenticated(res.ok))
      .catch(() => setIsAuthenticated(false));
  }, []);

  return (
    <header className="sticky top-0 z-40 w-full border-b bg-background/95 backdrop-blur-sm">
      <div className="container flex h-14 items-center justify-between">
        <div className="flex items-center gap-8">
          <Link href="/" className="flex items-center gap-2">
            <div className="flex size-7 items-center justify-center rounded-md bg-primary text-primary-foreground font-semibold">
              <Layers className="size-4" />
            </div>
            <span className="font-semibold text-base tracking-tight text-foreground">
              PDFFlow
            </span>
          </Link>

          <nav className="hidden md:flex items-center gap-6 text-sm">
            <Link
              href="/#tools"
              className="text-muted-foreground transition-colors hover:text-foreground"
            >
              All tools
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

        <div className="flex items-center gap-4">
          <span className="hidden lg:inline-flex text-xs text-muted-foreground">
            Local browser processing
          </span>

          {isAuthenticated ? (
            <Button variant="ghost" size="sm" asChild>
              <Link href="/account" className="flex items-center gap-1.5 text-xs">
                <User className="size-3.5" />
                <span>Account</span>
              </Link>
            </Button>
          ) : (
            <Link
              href="/login"
              className="text-xs font-medium text-muted-foreground hover:text-foreground transition-colors px-2 py-1"
            >
              Sign in
            </Link>
          )}

          <Button size="sm" className="h-8 text-xs px-3.5" asChild>
            <Link href="/#tools">
              Get started
            </Link>
          </Button>
        </div>
      </div>
    </header>
  );
}
