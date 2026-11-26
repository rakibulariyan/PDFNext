import Link from "next/link";
import { ArrowRight } from "lucide-react";
import {
  CONVERT_TO_PDF_SLUGS,
  CONVERT_FROM_PDF_SLUGS,
  OPTIMIZE_PDF_SLUGS,
  getToolsBySlugs,
  type ToolDefinition,
} from "@/config/tools";
import { TOOL_VISUALS } from "@/components/tools/tool-icons";
import { cn } from "@/lib/utils";

function ConversionToolGrid({ tools }: { tools: ToolDefinition[] }) {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
      {tools.map((tool) => {
        const visual = TOOL_VISUALS[tool.slug];
        const Icon = visual?.icon;
        return (
          <Link
            key={tool.slug}
            href={`/tools/${tool.slug}`}
            className={cn(
              "tool-card group h-full bg-white dark:bg-surface-container-lowest/80 dark:hover:bg-surface-container-low border border-slate-200/90 dark:border-white/[0.08] rounded-xl dark:rounded-2xl p-5 sm:p-6 shadow-sm hover:shadow-md dark:hover:shadow-glow-blue transition-all duration-200 flex flex-col gap-4 hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              visual?.hoverBorder ||
                "hover:border-slate-300 dark:hover:border-blue-500/40"
            )}
          >
            <div
              className={cn(
                "w-11 h-11 sm:w-12 sm:h-12 rounded-lg sm:rounded-xl text-white flex items-center justify-center shadow-xs group-hover:scale-105 transition-transform",
                visual?.iconBg || "bg-blue-600"
              )}
            >
              {Icon && <Icon className="size-6" />}
            </div>
            <div className="flex flex-col gap-1.5">
              <h3
                className={cn(
                  "text-base font-bold text-slate-900 dark:text-white transition-colors",
                  visual?.hoverText ||
                    "group-hover:text-blue-600 dark:group-hover:text-blue-400"
                )}
              >
                {tool.name}
              </h3>
              <p className="text-xs text-slate-600 dark:text-on-surface-variant leading-relaxed">
                {tool.description}
              </p>
            </div>
          </Link>
        );
      })}
    </div>
  );
}

export function HomeConversionSections() {
  const convertToTools = getToolsBySlugs(CONVERT_TO_PDF_SLUGS);
  const convertFromTools = getToolsBySlugs(CONVERT_FROM_PDF_SLUGS);
  const optimizeTools = getToolsBySlugs(OPTIMIZE_PDF_SLUGS);

  return (
    <section
      id="conversion-tools"
      className="w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-12 sm:pb-16 flex flex-col gap-12"
    >
      {/* Optimize PDF */}
      <div className="flex flex-col gap-5">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div className="flex flex-col gap-1.5">
            <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              Optimize PDF
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-on-surface-variant">
              Compress oversized PDFs, repair damaged files, and make scanned PDFs searchable.
            </p>
          </div>
          <Link
            href="/tools"
            className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-blue-600 dark:text-blue-400 hover:underline w-fit"
          >
            <span>View All Tools</span>
            <ArrowRight className="size-4" />
          </Link>
        </div>
        <ConversionToolGrid tools={optimizeTools} />
      </div>
      {/* Convert to PDF */}
      <div className="flex flex-col gap-5">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div className="flex flex-col gap-1.5">
            <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              Convert to PDF
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-on-surface-variant">
              Turn images, Office documents, and HTML markup into clean PDF files.
            </p>
          </div>
          <Link
            href="/tools"
            className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-blue-600 dark:text-blue-400 hover:underline w-fit"
          >
            <span>View All Tools</span>
            <ArrowRight className="size-4" />
          </Link>
        </div>
        <ConversionToolGrid tools={convertToTools} />
      </div>

      {/* Convert from PDF */}
      <div className="flex flex-col gap-5">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div className="flex flex-col gap-1.5">
            <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              Convert from PDF
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-on-surface-variant">
              Export PDF pages to crisp images or editable Word, PowerPoint, and Excel files.
            </p>
          </div>
          <Link
            href="/tools"
            className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-blue-600 dark:text-blue-400 hover:underline w-fit"
          >
            <span>View All Tools</span>
            <ArrowRight className="size-4" />
          </Link>
        </div>
        <ConversionToolGrid tools={convertFromTools} />
      </div>
    </section>
  );
}
