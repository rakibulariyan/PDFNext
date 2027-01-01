import { notFound } from "next/navigation";
import { Metadata } from "next";
import Link from "next/link";
import { ChevronRight, HardDriveDownload, FileText } from "lucide-react";
import { TOOLS } from "@/config/tools";
import { getCanonicalUrl, TOOL_SEO_PROFILES } from "@/config/seo";
import { TOOL_VISUALS } from "@/components/tools/tool-icons";
import { ToolSeoContent } from "@/components/tools/ToolSeoContent";
import { UsageBadge } from "@/components/quota/UsageBadge";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { MergePdfTool } from "@/components/tools/MergePdfTool";
import { SplitPdfTool } from "@/components/tools/SplitPdfTool";
import { OrganizePagesTool } from "@/components/tools/OrganizePagesTool";
import { WatermarkPdfTool } from "@/components/tools/WatermarkPdfTool";
import { ImageToPdfTool } from "@/components/tools/ImageToPdfTool";
import { PdfToImageTool } from "@/components/tools/PdfToImageTool";
import { PageNumbersTool } from "@/components/tools/PageNumbersTool";
import { EditMetadataTool } from "@/components/tools/EditMetadataTool";
import { EditPdfTool } from "@/components/tools/EditPdfTool";
import { OcrPdfTool } from "@/components/tools/OcrPdfTool";
import { PdfToWordTool } from "@/components/tools/PdfToWordTool";
import { WordToPdfTool } from "@/components/tools/WordToPdfTool";
import { BatchServerConversionTool } from "@/components/tools/BatchServerConversionTool";
import { ExcelConversionTool } from "@/components/tools/ExcelConversionTool";
import { HtmlToPdfTool } from "@/components/tools/HtmlToPdfTool";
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

  const seo = TOOL_SEO_PROFILES[tool.slug];
  const url = getCanonicalUrl(`/tools/${tool.slug}`);
  const title = seo?.seoTitle || `${tool.name} — Free Online PDF Tool | PDFNext`;
  const description = seo?.metaDescription || tool.description;

  return {
    title,
    description,
    keywords: seo ? [seo.primaryKeyword, ...seo.secondaryKeywords] : undefined,
    alternates: {
      canonical: url,
    },
    robots: {
      index: true,
      follow: true,
    },
    openGraph: {
      title,
      description,
      url,
      siteName: "PDFNext",
      type: "website",
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
    },
  };
}

export default function ToolPage({ params }: ToolPageProps) {
  const tool = TOOLS.find((t) => t.slug === params.slug);

  if (!tool) {
    notFound();
  }

  const isBrowserTool = tool.mode === "browser";
  const visual = TOOL_VISUALS[tool.slug];
  const ToolIcon = visual?.icon || FileText;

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
      case "png-to-pdf":
        return <ImageToPdfTool variant="png" toolSlug="png-to-pdf" />;
      case "jpg-to-pdf":
        return <ImageToPdfTool variant="jpg" toolSlug="jpg-to-pdf" />;
      case "pdf-to-jpg":
        return <PdfToImageTool format="jpg" />;
      case "pdf-to-png":
        return <PdfToImageTool format="png" />;
      case "page-numbers":
        return <PageNumbersTool />;
      case "edit-metadata":
        return <EditMetadataTool />;
      case "edit-pdf":
        return <EditPdfTool />;
      case "ocr-pdf":
        return <OcrPdfTool />;
      case "pdf-to-word":
        return <PdfToWordTool />;
      case "word-to-pdf":
        return <WordToPdfTool />;
      case "powerpoint-to-pdf":
        return (
          <BatchServerConversionTool
            toolSlug="powerpoint-to-pdf"
            toolName={tool.name}
            accept=".ppt,.pptx,application/vnd.ms-powerpoint,application/vnd.openxmlformats-officedocument.presentationml.presentation"
            allowedExtensions={[".ppt", ".pptx"]}
            outputExtension=".pdf"
            maxFiles={tool.maxFiles}
            maxSizeMB={tool.maxSizeMB}
          />
        );
      case "pdf-to-powerpoint":
        return (
          <BatchServerConversionTool
            toolSlug="pdf-to-powerpoint"
            toolName={tool.name}
            accept="application/pdf"
            allowedExtensions={[".pdf"]}
            outputExtension=".pptx"
            maxFiles={tool.maxFiles}
            maxSizeMB={tool.maxSizeMB}
          />
        );
      case "html-to-pdf":
        return <HtmlToPdfTool />;
      case "excel-to-pdf":
        return (
          <ExcelConversionTool
            toolSlug="excel-to-pdf"
            toolName={tool.name}
            maxFiles={tool.maxFiles}
            maxSizeMB={tool.maxSizeMB}
          />
        );
      case "pdf-to-excel":
        return (
          <ExcelConversionTool
            toolSlug="pdf-to-excel"
            toolName={tool.name}
            maxFiles={tool.maxFiles}
            maxSizeMB={tool.maxSizeMB}
          />
        );
      case "compress-pdf":
      case "repair-pdf":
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

  const seo = TOOL_SEO_PROFILES[tool.slug];
  const canonicalUrl = getCanonicalUrl(`/tools/${tool.slug}`);

  const jsonLd: Record<string, unknown>[] = [
    {
      "@context": "https://schema.org",
      "@type": "SoftwareApplication",
      name: tool.name,
      description: seo?.metaDescription || tool.description,
      url: canonicalUrl,
      applicationCategory: "UtilitiesApplication",
      operatingSystem: "Web",
      offers: {
        "@type": "Offer",
        price: "0",
        priceCurrency: "INR",
      },
    },
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        {
          "@type": "ListItem",
          position: 1,
          name: "Home",
          item: getCanonicalUrl("/"),
        },
        {
          "@type": "ListItem",
          position: 2,
          name: "Tools",
          item: getCanonicalUrl("/tools"),
        },
        {
          "@type": "ListItem",
          position: 3,
          name: tool.name,
          item: canonicalUrl,
        },
      ],
    },
  ];

  if (seo && seo.faqs.length > 0) {
    jsonLd.push({
      "@context": "https://schema.org",
      "@type": "FAQPage",
      mainEntity: seo.faqs.map((faq) => ({
        "@type": "Question",
        name: faq.question,
        acceptedAnswer: {
          "@type": "Answer",
          text: faq.answer,
        },
      })),
    });
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 md:py-12 flex flex-col gap-8">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      {/* Breadcrumb Navigation */}
      <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-on-surface-variant">
        <Link href="/" className="hover:text-slate-900 dark:hover:text-white transition-colors">
          Home
        </Link>
        <ChevronRight className="size-3" />
        <Link href="/tools" className="hover:text-slate-900 dark:hover:text-white transition-colors">
          Tools
        </Link>
        <ChevronRight className="size-3" />
        <span className="text-slate-900 dark:text-white font-semibold">{tool.name}</span>
      </nav>

      {/* Tool Header */}
      <div className="flex flex-col items-center text-center max-w-2xl mx-auto">
        <div
          className={cn(
            "w-12 h-12 rounded-xl text-white flex items-center justify-center shadow-md mb-4",
            visual?.iconBg || "bg-blue-600"
          )}
        >
          <ToolIcon className="size-6" />
        </div>

        <div className="flex flex-wrap items-center justify-center gap-2 mb-3">
          <Badge variant="mono">{tool.category}</Badge>
          {!isBrowserTool && (
            <Badge variant="default" className="font-mono text-[11px]">
              <HardDriveDownload className="size-3" />
              Server Engine • 60 Min Auto-Purge
            </Badge>
          )}
          <UsageBadge toolSlug={tool.slug} />
        </div>

        <h1 className="text-2xl sm:text-4xl font-bold tracking-tight text-slate-900 dark:text-white mb-2">
          {seo?.h1Title || tool.name}
        </h1>
        <p className="text-xs sm:text-sm text-slate-600 dark:text-on-surface-variant max-w-lg leading-relaxed">
          {tool.description}
        </p>
      </div>

      {/* Tool Interface Mount */}
      <div className="w-full">{renderToolComponent()}</div>

      {/* Crawlable SEO Content, How-To Steps, FAQs & Related Tools */}
      {seo && <ToolSeoContent tool={tool} seo={seo} />}
    </div>
  );
}
