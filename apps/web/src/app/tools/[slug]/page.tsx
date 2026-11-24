import { notFound } from "next/navigation";
import { Metadata } from "next";
import Link from "next/link";
import { ChevronRight, ShieldCheck, HardDriveDownload, FileText } from "lucide-react";
import { TOOLS } from "@/config/tools";
import { Badge } from "@/components/ui/badge";
import { MergePdfTool } from "@/components/tools/MergePdfTool";
import { SplitPdfTool } from "@/components/tools/SplitPdfTool";
import { OrganizePagesTool } from "@/components/tools/OrganizePagesTool";
import { WatermarkPdfTool } from "@/components/tools/WatermarkPdfTool";
import { ImageToPdfTool } from "@/components/tools/ImageToPdfTool";
import { PdfToImageTool } from "@/components/tools/PdfToImageTool";
import { PageNumbersTool } from "@/components/tools/PageNumbersTool";
import { EditMetadataTool } from "@/components/tools/EditMetadataTool";
import { EditPdfTool } from "@/components/tools/EditPdfTool";
import { ServerJobTool } from "@/components/tools/ServerJobTool";

interface ToolPageProps {
  params: {
    slug: string;
  };
}

export function generateStaticParams() {
  return TOOLS.map((tool) => ({ slug: tool.slug }));
}

export function generateMetadata({ params }: ToolPageProps): Metadata {
  const tool = TOOLS.find((t) => t.slug === params.slug);
  if (!tool) return {};

  const baseUrl = process.env.NEXT_PUBLIC_APP_URL || "https://pdfflow.com";
  const url = `${baseUrl}/tools/${tool.slug}`;

  return {
    title: `${tool.name} — Free & Fast Online Tool | PDFFlow`,
    description: tool.description,
    alternates: {
      canonical: url,
    },
    openGraph: {
      title: `${tool.name} — PDFFlow`,
      description: tool.description,
      url,
      siteName: "PDFFlow",
      type: "website",
    },
    twitter: {
      card: "summary_large_image",
      title: `${tool.name} — PDFFlow`,
      description: tool.description,
    },
  };
}

export default function ToolPage({ params }: ToolPageProps) {
  const tool = TOOLS.find((t) => t.slug === params.slug);

  if (!tool) {
    notFound();
  }

  const isBrowserTool = tool.mode === "browser";

  const renderToolComponent = () => {
    switch (tool.slug) {
      case "merge-pdf":
        return <MergePdfTool />;
      case "split-pdf":
        return <SplitPdfTool />;
      case "organize-pages":
        return <OrganizePagesTool />;
      case "watermark-pdf":
        return <WatermarkPdfTool />;
      case "jpg-to-pdf":
        return <ImageToPdfTool />;
      case "pdf-to-jpg":
        return <PdfToImageTool />;
      case "page-numbers":
        return <PageNumbersTool />;
      case "edit-metadata":
        return <EditMetadataTool />;
      case "edit-pdf":
        return <EditPdfTool />;
      case "compress-pdf":
      case "protect-pdf":
      case "unlock-pdf":
        return (
          <ServerJobTool
            toolSlug={tool.slug}
            toolName={tool.name}
            maxSizeMB={tool.maxSizeMB}
          />
        );
      default:
        return (
          <div className="max-w-xl mx-auto p-12 text-center rounded-xl border border-dashed bg-card flex flex-col items-center gap-3">
            <FileText className="size-8 text-muted-foreground" />
            <h3 className="font-semibold text-base text-foreground">
              {tool.name}
            </h3>
            <p className="text-xs text-muted-foreground max-w-md">
              Tool configuration ready.
            </p>
          </div>
        );
    }
  };

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "WebApplication",
    name: tool.name,
    description: tool.description,
    applicationCategory: "UtilitiesApplication",
    operatingSystem: "All",
    offers: {
      "@type": "Offer",
      price: "0",
      priceCurrency: "USD",
    },
  };

  return (
    <div className="container py-8 md:py-12 flex flex-col gap-8">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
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
            <Badge
              variant="outline"
              className="text-xs text-success border-success/30 flex items-center gap-1"
            >
              <ShieldCheck className="size-3" />
              Runs 100% in Browser
            </Badge>
          ) : (
            <Badge
              variant="outline"
              className="text-xs text-primary border-primary/30 flex items-center gap-1"
            >
              <HardDriveDownload className="size-3" />
              Server Processed
            </Badge>
          )}
        </div>

        <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-foreground mb-2">
          {tool.name}
        </h1>
        <p className="text-xs sm:text-sm text-muted-foreground max-w-lg leading-relaxed">
          {tool.description}
        </p>

        {isBrowserTool ? (
          <div className="inline-flex items-center gap-1.5 text-xs text-muted-foreground mt-3 border border-border/70 rounded-md px-3 py-1 bg-secondary/30">
            <ShieldCheck className="size-3.5 text-success" />
            <span>Local processing: Files stay on your device</span>
          </div>
        ) : (
          <div className="inline-flex items-center gap-1.5 text-xs text-muted-foreground mt-3 border border-border/70 rounded-md px-3 py-1 bg-secondary/30">
            <HardDriveDownload className="size-3.5 text-primary" />
            <span>Data retention: Server files are deleted within 60 minutes</span>
          </div>
        )}
      </div>

      {/* Tool Interface Mount */}
      <div className="w-full">{renderToolComponent()}</div>
    </div>
  );
}
