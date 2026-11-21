import Link from "next/link";
import {
  Layers,
  ShieldCheck,
  Zap,
  ArrowRight,
  FileCheck2,
  HardDriveDownload,
  Lock,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { TOOLS } from "@/config/tools";

export default function HomePage() {
  const browserTools = TOOLS.filter((t) => t.mode === "browser");
  const serverTools = TOOLS.filter((t) => t.mode === "server");

  return (
    <div className="flex flex-col gap-16 pb-16">
      {/* Hero Section */}
      <section className="relative overflow-hidden pt-12 md:pt-20 pb-8 md:pb-12 border-b bg-gradient-to-b from-primary/5 via-background to-background">
        <div className="container flex flex-col items-center text-center max-w-3xl">
          <div className="inline-flex items-center gap-2 rounded-full border bg-background px-3.5 py-1 text-xs font-semibold text-muted-foreground shadow-xs mb-6">
            <span className="flex size-2 rounded-full bg-success animate-pulse" />
            <span>Zero-Upload Local Processing</span>
            <span className="text-border">•</span>
            <span className="text-primary">100% Private</span>
          </div>

          <h1 className="text-4xl sm:text-5xl md:text-6xl font-extrabold tracking-tight text-foreground leading-[1.15] mb-6">
            The high-precision PDF toolkit built for{" "}
            <span className="text-primary underline decoration-primary/30 decoration-wavy decoration-2">
              honest privacy.
            </span>
          </h1>

          <p className="text-lg md:text-xl text-muted-foreground max-w-2xl mb-8 leading-relaxed">
            Merge, split, organize, and convert PDFs directly in your browser.
            Files never leave your device unless server-grade compression or
            encryption is explicitly required.
          </p>

          <div className="flex flex-col sm:flex-row items-center gap-3 w-full sm:w-auto">
            <Button size="lg" className="w-full sm:w-auto" asChild>
              <Link href="/tools/merge-pdf">
                Merge PDF Documents
                <ArrowRight className="size-4 ml-2" />
              </Link>
            </Button>
            <Button size="lg" variant="outline" className="w-full sm:w-auto" asChild>
              <Link href="#tools">Explore All Tools</Link>
            </Button>
          </div>

          <div className="grid grid-cols-3 gap-6 sm:gap-12 mt-12 pt-8 border-t w-full text-center">
            <div>
              <p className="text-2xl font-bold text-foreground">100%</p>
              <p className="text-xs text-muted-foreground">Client Execution</p>
            </div>
            <div>
              <p className="text-2xl font-bold text-foreground">&lt; 1s</p>
              <p className="text-xs text-muted-foreground">Zero Latency Merge</p>
            </div>
            <div>
              <p className="text-2xl font-bold text-foreground">0 B</p>
              <p className="text-xs text-muted-foreground">Uploaded to Cloud</p>
            </div>
          </div>
        </div>
      </section>

      {/* Tools Directory */}
      <section id="tools" className="container flex flex-col gap-8 scroll-mt-20">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground mb-2">
              Every PDF Tool You Need
            </h2>
            <p className="text-sm text-muted-foreground max-w-xl">
              Engineered with clear separation: client-side tools run in your
              device memory; server tools use bounded background workers with
              automated 60-minute cleanup.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <Badge variant="outline" className="text-xs py-1">
              {TOOLS.length} Tools Available
            </Badge>
          </div>
        </div>

        {/* Browser Tools Category */}
        <div className="flex flex-col gap-4">
          <div className="flex items-center gap-2">
            <ShieldCheck className="size-4 text-success" />
            <h3 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
              Browser-Processed Tools (Zero Upload)
            </h3>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {browserTools.map((tool) => (
              <Link
                key={tool.slug}
                href={`/tools/${tool.slug}`}
                className="group focus:outline-none focus:ring-2 focus:ring-primary rounded-lg"
              >
                <Card className="h-full border transition-all hover:border-primary/50 hover:shadow-md bg-card">
                  <CardHeader className="p-5 flex flex-col h-full justify-between">
                    <div>
                      <div className="flex items-center justify-between mb-3">
                        <Badge variant="secondary" className="text-[10px]">
                          {tool.category}
                        </Badge>
                        <span className="text-[11px] text-success font-medium flex items-center gap-1">
                          <Zap className="size-3" /> Browser
                        </span>
                      </div>
                      <CardTitle className="text-base font-semibold group-hover:text-primary transition-colors">
                        {tool.name}
                      </CardTitle>
                      <CardDescription className="text-xs mt-2 line-clamp-2">
                        {tool.description}
                      </CardDescription>
                    </div>

                    <div className="mt-4 pt-3 border-t flex items-center justify-between text-xs text-muted-foreground">
                      <span>Max {tool.maxSizeMB} MB</span>
                      <ArrowRight className="size-3.5 text-muted-foreground group-hover:text-primary group-hover:translate-x-1 transition-all" />
                    </div>
                  </CardHeader>
                </Card>
              </Link>
            ))}
          </div>
        </div>

        {/* Server Tools Category */}
        <div className="flex flex-col gap-4 mt-6">
          <div className="flex items-center gap-2">
            <HardDriveDownload className="size-4 text-primary" />
            <h3 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
              Server-Processed Tools (Ghostscript & qpdf Engines)
            </h3>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {serverTools.map((tool) => (
              <Link
                key={tool.slug}
                href={`/tools/${tool.slug}`}
                className="group focus:outline-none focus:ring-2 focus:ring-primary rounded-lg"
              >
                <Card className="h-full border transition-all hover:border-primary/50 hover:shadow-md bg-card">
                  <CardHeader className="p-5 flex flex-col h-full justify-between">
                    <div>
                      <div className="flex items-center justify-between mb-3">
                        <Badge variant="secondary" className="text-[10px]">
                          {tool.category}
                        </Badge>
                        <Badge variant="outline" className="text-[10px] text-primary border-primary/30">
                          {tool.badge || "Server"}
                        </Badge>
                      </div>
                      <CardTitle className="text-base font-semibold group-hover:text-primary transition-colors">
                        {tool.name}
                      </CardTitle>
                      <CardDescription className="text-xs mt-2 line-clamp-2">
                        {tool.description}
                      </CardDescription>
                    </div>

                    <div className="mt-4 pt-3 border-t flex items-center justify-between text-xs text-muted-foreground">
                      <span>Auto-delete: 60 mins</span>
                      <ArrowRight className="size-3.5 text-muted-foreground group-hover:text-primary group-hover:translate-x-1 transition-all" />
                    </div>
                  </CardHeader>
                </Card>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* Trust & Architecture Principles Section */}
      <section className="container">
        <div className="rounded-2xl border bg-muted/20 p-8 md:p-12">
          <div className="max-w-2xl mb-8">
            <h2 className="text-2xl font-bold tracking-tight text-foreground mb-2">
              Privacy by Architecture, Not Just by Policy
            </h2>
            <p className="text-sm text-muted-foreground">
              Most online PDF services upload every file to a remote server. PDFFlow
              inverts this model using client WebAssembly and pdf-lib engines.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="flex flex-col gap-2">
              <div className="flex size-10 items-center justify-center rounded-lg bg-success/10 text-success mb-2">
                <ShieldCheck className="size-5" />
              </div>
              <h3 className="font-semibold text-base text-foreground">
                Zero Cloud Uploads for Edits
              </h3>
              <p className="text-xs text-muted-foreground leading-relaxed">
                When you merge, split, reorder, or rotate documents, your files
                stay directly inside your browser&apos;s memory. No network transfer.
              </p>
            </div>

            <div className="flex flex-col gap-2">
              <div className="flex size-10 items-center justify-center rounded-lg bg-primary/10 text-primary mb-2">
                <Lock className="size-5" />
              </div>
              <h3 className="font-semibold text-base text-foreground">
                Isolated 60-Minute Retention
              </h3>
              <p className="text-xs text-muted-foreground leading-relaxed">
                When server engines like Ghostscript or qpdf are required for
                compression, jobs run in private storage and are scrubbed within
                60 minutes.
              </p>
            </div>

            <div className="flex flex-col gap-2">
              <div className="flex size-10 items-center justify-center rounded-lg bg-foreground/10 text-foreground mb-2">
                <FileCheck2 className="size-5" />
              </div>
              <h3 className="font-semibold text-base text-foreground">
                No Account Required
              </h3>
              <p className="text-xs text-muted-foreground leading-relaxed">
                Get your work done instantly as a guest without mandatory
                sign-ups or dark patterns.
              </p>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
