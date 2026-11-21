import { notFound } from "next/navigation";
import Link from "next/link";
import { ChevronRight, ShieldCheck, HardDriveDownload, Sparkles } from "lucide-react";
import { TOOLS } from "@/config/tools";
import { Badge } from "@/components/ui/badge";
import { MergePdfTool } from "@/components/tools/MergePdfTool";

interface ToolPageProps {
  params: {
    slug: string;
  };
}

export function generateStaticParams() {
  return TOOLS.map((tool) => ({ slug: tool.slug }));
}

export default function ToolPage({ params }: ToolPageProps) {
  const tool = TOOLS.find((t) => t.slug === params.slug);

  if (!tool) {
    notFound();
  }

  const isBrowserTool = tool.mode === "browser";

  return (
    <div className="container py-8 md:py-12 flex flex-col gap-8">
      {/* Breadcrumb Navigation */}
      <nav className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <Link href="/" className="hover:text-foreground transition-colors">
          Home
        </Link>
        <ChevronRight className="size-3" />
        <Link href="/#tools" className="hover:text-foreground transition-colors">
          Tools
        </Link>
        <ChevronRight className="size-3" />
        <span className="text-foreground font-medium">{tool.name}</span>
      </nav>

      {/* Tool Header */}
      <div className="flex flex-col items-center text-center max-w-2xl mx-auto">
        <div className="flex items-center gap-2 mb-3">
          <Badge variant="secondary" className="text-xs">
            {tool.category}
          </Badge>
          {isBrowserTool ? (
            <Badge variant="outline" className="text-xs text-success border-success/30 flex items-center gap-1">
              <ShieldCheck className="size-3" />
              Runs 100% in Browser
            </Badge>
          ) : (
            <Badge variant="outline" className="text-xs text-primary border-primary/30 flex items-center gap-1">
              <HardDriveDownload className="size-3" />
              Server Processed
            </Badge>
          )}
        </div>

        <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-foreground mb-3">
          {tool.name}
        </h1>
        <p className="text-sm md:text-base text-muted-foreground leading-relaxed">
          {tool.description}
        </p>

        {isBrowserTool ? (
          <p className="text-xs text-muted-foreground mt-3 bg-muted/40 rounded-full px-3.5 py-1">
            🔒 Privacy Guarantee: Documents are processed locally and never uploaded.
          </p>
        ) : (
          <p className="text-xs text-muted-foreground mt-3 bg-muted/40 rounded-full px-3.5 py-1">
            ⏱️ Retention Guarantee: Server storage is automatically scrubbed within 60 minutes.
          </p>
        )}
      </div>

      {/* Tool Interface Mount */}
      <div className="w-full">
        {tool.slug === "merge-pdf" ? (
          <MergePdfTool />
        ) : (
          <div className="max-w-xl mx-auto p-12 text-center rounded-xl border border-dashed bg-card flex flex-col items-center gap-3">
            <Sparkles className="size-8 text-primary" />
            <h3 className="font-semibold text-base text-foreground">
              {tool.name} Implementation Ready
            </h3>
            <p className="text-xs text-muted-foreground max-w-md">
              {isBrowserTool
                ? "This browser-based tool is scheduled in Phase 2 of the roadmap."
                : "This server-based engine tool is scheduled in Phase 4 after the RQ queue pipeline."}
            </p>
            <Link href="/tools/merge-pdf" className="mt-2 text-xs text-primary font-medium hover:underline">
              Try Merge PDF (Active Phase 1 Tool) →
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}
