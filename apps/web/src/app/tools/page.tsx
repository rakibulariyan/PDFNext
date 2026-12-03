import type { Metadata } from "next";
import { ToolsExplorer } from "@/components/home/ToolsExplorer";
import { TOOLS } from "@/config/tools";
import { getCanonicalUrl } from "@/config/seo";

export const metadata: Metadata = {
  title: `All ${TOOLS.length} PDF Tools â€” Convert, Edit, Merge & Secure | PDFNext`,
  description:
    "Browse every PDFNext tool in one place. Convert to and from PDF (PNG, JPG, Word, PowerPoint, Excel, HTML), merge, split, compress, edit, and protect PDFs.",
  alternates: {
    canonical: getCanonicalUrl("/tools"),
  },
};

export default function AllToolsPage() {
  return (
    <div className="flex flex-col w-full pt-4 pb-12">
      <div className="w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6">
        <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 dark:text-white">
          All PDF Tools
        </h1>
        <p className="mt-2 text-sm sm:text-base text-slate-600 dark:text-on-surface-variant max-w-2xl">
          Search or filter all {TOOLS.length} browser-first and isolated server PDF tools.
        </p>
      </div>
      <ToolsExplorer />
    </div>
  );
}
