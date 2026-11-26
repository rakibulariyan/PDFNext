"use client";

import Link from "next/link";
import { motion } from "motion/react";
import { Layers, HeartPulse, Newspaper, ArrowUpRight, ArrowRight } from "lucide-react";
import type { EcosystemProject } from "@/config/about";
import { cn } from "@/lib/utils";

interface EcosystemShowcaseProps {
  projects: readonly EcosystemProject[];
}

const PROJECT_ICON_MAP: Record<string, React.ComponentType<{ className?: string }>> = {
  pdfflow: Layers,
  aidwellness: HeartPulse,
  axomtimes: Newspaper,
};

const ACCENT_STYLES: Record<
  EcosystemProject["accentColor"],
  { badge: string; iconBox: string }
> = {
  blue: {
    badge:
      "bg-blue-50 dark:bg-blue-500/10 text-[#2563EB] dark:text-blue-400 border-blue-200/80 dark:border-blue-500/20",
    iconBox:
      "bg-blue-50 dark:bg-blue-500/15 text-[#2563EB] dark:text-blue-400 border-blue-100 dark:border-blue-500/20",
  },
  emerald: {
    badge:
      "bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-200/80 dark:border-emerald-500/20",
    iconBox:
      "bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-100 dark:border-emerald-500/20",
  },
  amber: {
    badge:
      "bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-200/80 dark:border-amber-500/20",
    iconBox:
      "bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-400 border-amber-100 dark:border-amber-500/20",
  },
};

export function EcosystemShowcase({ projects }: EcosystemShowcaseProps) {
  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-5 sm:gap-6">
      {projects.map((project, index) => {
        const Icon = PROJECT_ICON_MAP[project.id] ?? Layers;
        const accent = ACCENT_STYLES[project.accentColor];

        const cardContent = (
          <div className="h-full flex flex-col justify-between gap-5 p-6 rounded-2xl border border-slate-200/90 dark:border-white/[0.08] bg-white dark:bg-surface-container-lowest/90 hover:border-[#2563EB]/40 dark:hover:border-blue-500/40 shadow-card-elevation hover:shadow-card-elevation-hover dark:shadow-sm transition-all duration-200 hover:-translate-y-0.5">
            <div className="flex flex-col gap-4">
              <div className="flex items-center justify-between gap-3">
                <div
                  className={cn(
                    "w-11 h-11 rounded-xl border flex items-center justify-center shrink-0",
                    accent.iconBox
                  )}
                >
                  <Icon className="size-5" />
                </div>
                <span
                  className={cn(
                    "inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-mono font-semibold border",
                    accent.badge
                  )}
                >
                  {project.category}
                </span>
              </div>

              <div className="space-y-1.5">
                <h3 className="text-lg font-bold text-[#161616] dark:text-white group-hover:text-[#2563EB] dark:group-hover:text-blue-400 transition-colors">
                  {project.name}
                </h3>
                <p className="text-xs sm:text-sm text-slate-600 dark:text-on-surface-variant leading-relaxed">
                  {project.description}
                </p>
              </div>
            </div>

            <div className="pt-2 border-t border-slate-100 dark:border-white/[0.05] flex items-center justify-between text-xs font-semibold text-[#2563EB] dark:text-blue-400">
              <span>
                {project.isCurrentProduct ? "Explore PDFFlow" : "View via BarakWebsoft"}
              </span>
              {project.isExternal ? (
                <ArrowUpRight className="size-4 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
              ) : (
                <ArrowRight className="size-4 transition-transform duration-200 group-hover:translate-x-0.5" />
              )}
            </div>
          </div>
        );

        return (
          <motion.div
            key={project.id}
            initial={{ opacity: 0, y: 14 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: "-50px" }}
            transition={{ duration: 0.35, delay: index * 0.08, ease: "easeOut" }}
            className="group"
          >
            {project.isExternal ? (
              <a
                href={project.href}
                target="_blank"
                rel="noopener noreferrer"
                className="block h-full rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:ring-offset-2 dark:focus-visible:ring-offset-[#090D16]"
              >
                {cardContent}
              </a>
            ) : (
              <Link
                href={project.href}
                className="block h-full rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:ring-offset-2 dark:focus-visible:ring-offset-[#090D16]"
              >
                {cardContent}
              </Link>
            )}
          </motion.div>
        );
      })}
    </div>
  );
}
