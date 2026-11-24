import Link from "next/link";
import {
  ShieldCheck,
  Zap,
  ArrowRight,
  FileCheck2,
  HardDriveDownload,
  Lock,
  FileText,
  Sliders,
  Check,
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
      {/* Hero Section: Asymmetric Split with Real Document Workbench Preview */}
      <section className="border-b bg-background pt-12 md:pt-16 pb-12 md:pb-16">
        <div className="container">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
            {/* Left Column: Headlines & Actions */}
            <div className="lg:col-span-6 flex flex-col items-start text-left">
              <div className="inline-flex items-center gap-2 rounded-md border border-border/70 bg-secondary/50 px-3 py-1 text-xs text-muted-foreground mb-6">
                <span className="size-1.5 rounded-full bg-success" />
                <span>Client-first execution</span>
                <span className="text-border">/</span>
                <span>Zero cloud uploads</span>
              </div>

              <h1 className="text-3xl sm:text-4xl md:text-5xl font-medium tracking-tight text-foreground leading-[1.12] mb-5">
                Fast PDF tools that run in your browser
              </h1>

              <p className="text-base text-muted-foreground max-w-lg mb-8 leading-relaxed">
                Merge, split, organize, and edit documents locally. Files stay on your machine without server uploads unless server-grade optimization is needed.
              </p>

              <div className="flex flex-col sm:flex-row items-center gap-3 w-full sm:w-auto">
                <Button size="lg" className="h-10 text-xs px-5 w-full sm:w-auto" asChild>
                  <Link href="/tools/merge-pdf">
                    Merge documents
                    <ArrowRight className="size-3.5 ml-1.5" />
                  </Link>
                </Button>
                <Button size="lg" variant="outline" className="h-10 text-xs px-5 w-full sm:w-auto" asChild>
                  <Link href="#tools">Browse all tools</Link>
                </Button>
              </div>

              {/* Quiet tabular metrics */}
              <div className="grid grid-cols-3 gap-6 mt-10 pt-6 border-t w-full">
                <div>
                  <p className="text-xl font-medium tabular-nums text-foreground">100%</p>
                  <p className="text-xs text-muted-foreground mt-0.5">Browser execution</p>
                </div>
                <div>
                  <p className="text-xl font-medium tabular-nums text-foreground">0 B</p>
                  <p className="text-xs text-muted-foreground mt-0.5">Cloud upload for client tools</p>
                </div>
                <div>
                  <p className="text-xl font-medium tabular-nums text-foreground">60 min</p>
                  <p className="text-xs text-muted-foreground mt-0.5">Auto-delete on server jobs</p>
                </div>
              </div>
            </div>

            {/* Right Column: Real Document Workbench Scene (Material from the World of Print & Paper) */}
            <div className="lg:col-span-6 flex justify-center">
              <div className="w-full max-w-md rounded-xl border border-border/80 bg-secondary/30 p-4 shadow-sm select-none">
                {/* Workbench Top Bar */}
                <div className="flex items-center justify-between pb-3 mb-3 border-b border-border/60 text-xs text-muted-foreground">
                  <div className="flex items-center gap-2">
                    <FileText className="size-3.5 text-primary" />
                    <span className="font-mono text-[11px] text-foreground">Statement_Q3_Final.pdf</span>
                  </div>
                  <span className="tabular-nums text-[11px]">Page 1 of 2</span>
                </div>

                {/* Simulated White Paper Canvas */}
                <div className="relative rounded-lg bg-card border border-border/60 p-6 shadow-xs aspect-[4/5] flex flex-col justify-between overflow-hidden">
                  {/* Subtle document corner register mark */}
                  <div className="absolute top-2 left-2 size-2 border-t border-l border-muted-foreground/30" />
                  <div className="absolute top-2 right-2 size-2 border-t border-r border-muted-foreground/30" />

                  {/* Document Header Mock */}
                  <div className="space-y-3">
                    <div className="flex justify-between items-start">
                      <div className="space-y-1">
                        <div className="h-3 w-28 bg-foreground/15 rounded-xs" />
                        <div className="h-2 w-16 bg-muted-foreground/20 rounded-xs" />
                      </div>
                      <div className="h-6 w-16 rounded border border-border/70 bg-secondary/40 flex items-center justify-center text-[10px] text-muted-foreground">
                        Verified
                      </div>
                    </div>

                    <div className="w-full h-px bg-border/60 my-2" />

                    {/* Document Lines with an In-Place Editing Highlight */}
                    <div className="space-y-2 text-xs">
                      <div className="h-2 w-full bg-foreground/10 rounded-xs" />
                      <div className="h-2 w-5/6 bg-foreground/10 rounded-xs" />
                      <div className="h-2 w-4/6 bg-foreground/10 rounded-xs" />

                      {/* The moment: in-place text surgery indicator */}
                      <div className="relative inline-flex items-center gap-1.5 px-2 py-1 rounded bg-primary/10 border border-primary/30 text-primary text-[11px] font-mono mt-2">
                        <span className="size-1.5 rounded-full bg-primary" />
                        <span>In-place stream surgery: active</span>
                      </div>

                      <div className="h-2 w-full bg-foreground/10 rounded-xs mt-2" />
                      <div className="h-2 w-3/4 bg-foreground/10 rounded-xs" />
                    </div>
                  </div>

                  {/* Document Footer Simulation */}
                  <div className="pt-4 border-t border-border/60 flex items-center justify-between text-[10px] text-muted-foreground font-mono">
                    <span>A4 • 595 × 842 pt</span>
                    <span>No data transferred</span>
                  </div>
                </div>

                {/* Workbench Status Bar */}
                <div className="flex items-center justify-between pt-3 mt-3 text-[11px] text-muted-foreground">
                  <span className="flex items-center gap-1.5">
                    <Check className="size-3 text-success" />
                    <span>Memory isolated</span>
                  </span>
                  <span className="tabular-nums">0 ms network latency</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Tools Directory */}
      <section id="tools" className="container flex flex-col gap-8 scroll-mt-20">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <h2 className="text-xl sm:text-2xl font-semibold tracking-tight text-foreground mb-1.5">
              Available tools
            </h2>
            <p className="text-xs text-muted-foreground max-w-xl leading-relaxed">
              Separated by execution engine. Browser tools run entirely in device memory. Server operations use isolated temporary processes with automatic 60-minute deletion.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs text-muted-foreground border border-border/70 rounded-md px-2.5 py-1 tabular-nums">
              {TOOLS.length} tools
            </span>
          </div>
        </div>

        {/* Browser Tools Category */}
        <div className="flex flex-col gap-4">
          <div className="flex items-center gap-2">
            <ShieldCheck className="size-4 text-success" />
            <h3 className="text-xs font-semibold text-foreground">
              Browser-processed tools (zero upload)
            </h3>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {browserTools.map((tool) => (
              <Link
                key={tool.slug}
                href={`/tools/${tool.slug}`}
                className="group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-xl"
              >
                <Card className="h-full border border-border/80 transition-colors hover:border-primary/50 hover:bg-muted/10 bg-card">
                  <CardHeader className="p-5 flex flex-col h-full justify-between">
                    <div>
                      <div className="flex items-center justify-between mb-3">
                        <span className="text-[10px] font-medium text-muted-foreground px-1.5 py-0.5 rounded bg-secondary">
                          {tool.category}
                        </span>
                        <span className="text-[11px] text-success font-medium flex items-center gap-1">
                          <Zap className="size-3" /> Local
                        </span>
                      </div>
                      <CardTitle className="text-sm font-semibold text-foreground group-hover:text-primary transition-colors">
                        {tool.name}
                      </CardTitle>
                      <CardDescription className="text-xs mt-1.5 line-clamp-2 leading-relaxed">
                        {tool.description}
                      </CardDescription>
                    </div>

                    <div className="mt-4 pt-3 border-t flex items-center justify-between text-xs text-muted-foreground">
                      <span className="tabular-nums">Up to {tool.maxSizeMB} MB</span>
                      <ArrowRight className="size-3.5 text-muted-foreground group-hover:text-primary transition-colors" />
                    </div>
                  </CardHeader>
                </Card>
              </Link>
            ))}
          </div>
        </div>

        {/* Server Tools Category */}
        <div className="flex flex-col gap-4 mt-4">
          <div className="flex items-center gap-2">
            <HardDriveDownload className="size-4 text-primary" />
            <h3 className="text-xs font-semibold text-foreground">
              Server-processed tools (Ghostscript & qpdf engines)
            </h3>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {serverTools.map((tool) => (
              <Link
                key={tool.slug}
                href={`/tools/${tool.slug}`}
                className="group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-xl"
              >
                <Card className="h-full border border-border/80 transition-colors hover:border-primary/50 hover:bg-muted/10 bg-card">
                  <CardHeader className="p-5 flex flex-col h-full justify-between">
                    <div>
                      <div className="flex items-center justify-between mb-3">
                        <span className="text-[10px] font-medium text-muted-foreground px-1.5 py-0.5 rounded bg-secondary">
                          {tool.category}
                        </span>
                        <span className="text-[10px] font-medium text-primary px-1.5 py-0.5 rounded bg-primary/10">
                          {tool.badge || "Server"}
                        </span>
                      </div>
                      <CardTitle className="text-sm font-semibold text-foreground group-hover:text-primary transition-colors">
                        {tool.name}
                      </CardTitle>
                      <CardDescription className="text-xs mt-1.5 line-clamp-2 leading-relaxed">
                        {tool.description}
                      </CardDescription>
                    </div>

                    <div className="mt-4 pt-3 border-t flex items-center justify-between text-xs text-muted-foreground">
                      <span className="tabular-nums">Auto-delete: 60 min</span>
                      <ArrowRight className="size-3.5 text-muted-foreground group-hover:text-primary transition-colors" />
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
        <div className="rounded-xl border border-border/80 bg-muted/20 p-8 md:p-10">
          <div className="max-w-xl mb-8">
            <h2 className="text-lg sm:text-xl font-semibold tracking-tight text-foreground mb-1.5">
              Privacy by system architecture
            </h2>
            <p className="text-xs text-muted-foreground leading-relaxed">
              Standard web PDF utilities transfer documents over HTTP to remote servers. PDFFlow inverts this pattern by compiling parser and manipulation engines into client WebAssembly and JavaScript.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="flex flex-col gap-2">
              <div className="flex size-9 items-center justify-center rounded-md bg-secondary text-foreground mb-1">
                <ShieldCheck className="size-4 text-success" />
              </div>
              <h3 className="font-semibold text-sm text-foreground">
                In-memory client processing
              </h3>
              <p className="text-xs text-muted-foreground leading-relaxed">
                When you merge, split, rotate, or edit documents, processing occurs within your browser tab. Your files never touch a remote filesystem.
              </p>
            </div>

            <div className="flex flex-col gap-2">
              <div className="flex size-9 items-center justify-center rounded-md bg-secondary text-foreground mb-1">
                <Lock className="size-4 text-primary" />
              </div>
              <h3 className="font-semibold text-sm text-foreground">
                Automated 60-minute cleanup
              </h3>
              <p className="text-xs text-muted-foreground leading-relaxed">
                For server-side operations requiring Ghostscript or qpdf binaries, uploaded files are stored in private storage and scrubbed within 60 minutes.
              </p>
            </div>

            <div className="flex flex-col gap-2">
              <div className="flex size-9 items-center justify-center rounded-md bg-secondary text-foreground mb-1">
                <FileCheck2 className="size-4 text-foreground" />
              </div>
              <h3 className="font-semibold text-sm text-foreground">
                Guest access without friction
              </h3>
              <p className="text-xs text-muted-foreground leading-relaxed">
                All basic tools are accessible immediately without registration or personal data collection.
              </p>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
