"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { LayoutGrid, Search, SearchX } from "lucide-react";
import { motion } from "motion/react";
import { TOOLS } from "@/config/tools";
import { TOOL_CATEGORIES, TOOL_VISUALS } from "@/components/tools/tool-icons";
import { cn } from "@/lib/utils";

export function ToolsExplorer() {
  const [activeCategory, setActiveCategory] = useState<string>("All");
  const [query, setQuery] = useState("");
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        searchInputRef.current?.focus();
        searchInputRef.current?.select();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  const uniqueTools = useMemo(() => {
    const seen = new Set<string>();
    return TOOLS.filter((tool) => {
      if (seen.has(tool.slug)) return false;
      seen.add(tool.slug);
      return true;
    });
  }, []);

  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = { All: uniqueTools.length };
    for (const tool of uniqueTools) {
      counts[tool.category] = (counts[tool.category] || 0) + 1;
    }
    return counts;
  }, [uniqueTools]);

  const filteredTools = useMemo(() => {
    const q = query.trim().toLowerCase();
    return uniqueTools.filter((tool) => {
      const matchesCategory =
        activeCategory === "All" || tool.category === activeCategory;
      const matchesQuery =
        !q ||
        tool.name.toLowerCase().includes(q) ||
        tool.description.toLowerCase().includes(q) ||
        tool.category.toLowerCase().includes(q) ||
        tool.slug.toLowerCase().includes(q);
      return matchesCategory && matchesQuery;
    });
  }, [activeCategory, query, uniqueTools]);

  return (
    <section
      id="tools-explorer"
      className="w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-16 scroll-mt-20"
    >
      <div className="flex flex-col gap-6 sm:gap-8">
        {/* Section Header with Search Bar */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 sm:gap-6 pb-1 sm:pb-2">
          <div className="flex flex-col gap-1.5 sm:gap-2">
            <div className="inline-flex items-center gap-2 text-xs font-mono font-semibold text-blue-700 dark:text-blue-400 uppercase tracking-wider">
              <LayoutGrid className="size-4" />
              <span>PDF Tools Explorer</span>
            </div>
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
              {uniqueTools.length} precision tools for every document workflow
            </h2>
          </div>

          {/* Sleek Glass Search Input with Keyboard Shortcut Indicator */}
          <div className="relative w-full lg:w-96 group">
            <Search className="size-[18px] text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none group-focus-within:text-blue-600 dark:group-focus-within:text-blue-400 transition-colors" />
            <input
              ref={searchInputRef}
              id="tool-search"
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search PDF tools (e.g. merge, redact)..."
              aria-label="Search PDF tools"
              className="w-full h-11 pl-11 pr-14 rounded-xl bg-white dark:bg-surface-container-lowest/80 border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 text-sm focus:outline-none focus:border-blue-500 dark:focus:border-blue-500/50 focus:ring-2 focus:ring-blue-500/20 shadow-sm dark:shadow-inner-glow dark:backdrop-blur-md transition-all"
            />
            <div className="absolute right-3 top-1/2 -translate-y-1/2 flex items-center gap-0.5 pointer-events-none">
              <kbd className="px-1.5 py-0.5 text-[10px] font-mono font-semibold text-slate-500 dark:text-slate-400 bg-slate-100 dark:bg-surface-container border border-slate-200 dark:border-white/10 rounded">
                ⌘
              </kbd>
              <kbd className="px-1.5 py-0.5 text-[10px] font-mono font-semibold text-slate-500 dark:text-slate-400 bg-slate-100 dark:bg-surface-container border border-slate-200 dark:border-white/10 rounded">
                K
              </kbd>
            </div>
          </div>
        </div>

        {/* Category Filter Pills */}
        <div
          id="category-pills"
          className="flex items-center gap-2 overflow-x-auto pb-1 -mx-4 px-4 sm:mx-0 sm:px-0 sm:flex-wrap"
        >
          {TOOL_CATEGORIES.map((category) => {
            const isActive = activeCategory === category;
            const label = category === "All" ? "All Tools" : category;
            const count = categoryCounts[category] ?? 0;
            return (
              <button
                key={category}
                type="button"
                onClick={() => setActiveCategory(category)}
                className={cn(
                  "shrink-0 whitespace-nowrap px-4 py-2 rounded-xl text-xs transition-all inline-flex items-center gap-1.5",
                  isActive
                    ? "bg-blue-600 text-white font-semibold shadow-glow-blue border border-blue-600 dark:border-blue-400/40"
                    : "bg-white dark:bg-surface-container-low/70 text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-50 dark:hover:bg-surface-container-high border border-slate-200 dark:border-white/10 font-medium shadow-xs"
                )}
              >
                <span>{label}</span>
                <span
                  className={cn(
                    "font-mono text-[11px] px-1.5 py-0.5 rounded-md",
                    isActive
                      ? "bg-white/20 text-white"
                      : "bg-slate-100 dark:bg-white/10 text-slate-500 dark:text-slate-400"
                  )}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        {/* 12 Precision Tools Grid */}
        {filteredTools.length > 0 ? (
          <div
            id="tools-grid"
            className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5"
          >
            {filteredTools.map((tool, index) => {
              const visual = TOOL_VISUALS[tool.slug];
              const Icon = visual?.icon;
              return (
                <motion.div
                  key={tool.slug}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{
                    duration: 0.2,
                    delay: Math.min(index * 0.02, 0.2),
                  }}
                >
                  <Link
                    href={`/tools/${tool.slug}`}
                    className={cn(
                      "tool-card group h-full bg-white dark:bg-surface-container-lowest/80 dark:hover:bg-surface-container-low/90 border border-slate-200/90 dark:border-white/[0.08] rounded-xl dark:rounded-2xl p-5 sm:p-6 shadow-sm hover:shadow-md dark:hover:shadow-glow-blue transition-all duration-200 flex flex-col gap-4 hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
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
                </motion.div>
              );
            })}
          </div>
        ) : (
          <div
            id="tools-empty-state"
            className="bg-white dark:bg-surface-container-lowest/80 border border-slate-200 dark:border-white/10 rounded-2xl p-12 text-center shadow-sm dark:backdrop-blur-md flex flex-col items-center"
          >
            <SearchX className="size-9 text-slate-400 dark:text-slate-500" />
            <p className="text-base font-semibold text-slate-800 dark:text-white mt-3">
              No matching PDF tools found
            </p>
            <p className="text-xs text-slate-500 dark:text-on-surface-variant mt-1">
              Try clearing your search query or selecting &ldquo;All Tools&rdquo;.
            </p>
            <button
              type="button"
              onClick={() => {
                setQuery("");
                setActiveCategory("All");
              }}
              className="mt-4 px-4 py-2 rounded-lg text-xs font-semibold bg-blue-600 text-white hover:bg-blue-700 transition-colors"
            >
              Reset filters
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
