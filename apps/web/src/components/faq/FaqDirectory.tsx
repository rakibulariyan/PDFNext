"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  Search,
  SearchX,
  X,
  MessageSquare,
  ArrowRight,
  RotateCcw,
} from "lucide-react";
import { FAQS, FAQ_CATEGORIES, type FaqCategory } from "@/config/faqs";
import { FaqAccordion } from "@/components/faq/FaqAccordion";
import { cn } from "@/lib/utils";

type CategoryFilter = "All" | FaqCategory;

export function FaqDirectory() {
  const [activeCategory, setActiveCategory] = useState<CategoryFilter>("All");
  const [query, setQuery] = useState("");

  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = { All: FAQS.length };
    for (const cat of FAQ_CATEGORIES) {
      counts[cat] = FAQS.filter((item) => item.category === cat).length;
    }
    return counts;
  }, []);

  const filteredFaqs = useMemo(() => {
    const q = query.trim().toLowerCase();
    return FAQS.filter((item) => {
      const matchesCategory =
        activeCategory === "All" || item.category === activeCategory;
      if (!matchesCategory) return false;
      if (!q) return true;

      const haystack = [
        item.question,
        item.answer,
        item.category,
        ...(item.keywords ?? []),
      ]
        .join(" ")
        .toLowerCase();

      return haystack.includes(q);
    });
  }, [activeCategory, query]);

  const handleReset = () => {
    setQuery("");
    setActiveCategory("All");
  };

  return (
    <div className="flex flex-col gap-8 sm:gap-10">
      {/* Search & Category Controls */}
      <div className="flex flex-col gap-5">
        {/* Search Input */}
        <div className="relative w-full max-w-2xl mx-auto group">
          <Search
            aria-hidden="true"
            className="size-[18px] text-slate-400 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none group-focus-within:text-[#2563EB] dark:group-focus-within:text-blue-400 transition-colors"
          />
          <input
            id="faq-search"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search questions (e.g. merge, compress, privacy, limits)..."
            aria-label="Search frequently asked questions"
            className="w-full h-12 pl-11 pr-11 rounded-xl bg-white dark:bg-surface-container-lowest/90 border border-slate-200 dark:border-white/10 text-[#161616] dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 text-sm focus:outline-none focus:border-[#2563EB] dark:focus:border-blue-500/50 focus:ring-2 focus:ring-blue-500/20 shadow-sm dark:shadow-inner-glow transition-all"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              aria-label="Clear search"
              className="absolute right-3 top-1/2 -translate-y-1/2 w-7 h-7 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-surface-container transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
            >
              <X className="size-4" />
            </button>
          )}
        </div>

        {/* Category Filter Pills */}
        <div
          role="tablist"
          aria-label="FAQ categories"
          className="flex items-center gap-2 overflow-x-auto pb-1 -mx-4 px-4 sm:mx-0 sm:px-0 sm:flex-wrap sm:justify-center"
        >
          {(["All", ...FAQ_CATEGORIES] as const).map((category) => {
            const isActive = activeCategory === category;
            const count = categoryCounts[category] ?? 0;

            return (
              <button
                key={category}
                role="tab"
                type="button"
                aria-selected={isActive}
                onClick={() => setActiveCategory(category)}
                className={cn(
                  "shrink-0 whitespace-nowrap inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:ring-offset-2 dark:focus-visible:ring-offset-[#090D16]",
                  isActive
                    ? "bg-[#2563EB] text-white font-semibold shadow-glow-blue border border-[#2563EB] dark:border-blue-400/40"
                    : "bg-white dark:bg-surface-container-low/70 text-slate-700 dark:text-slate-300 hover:text-[#161616] dark:hover:text-white hover:bg-slate-50 dark:hover:bg-surface-container-high border border-slate-200 dark:border-white/10 font-medium shadow-xs"
                )}
              >
                <span>{category === "All" ? "All Questions" : category}</span>
                <span
                  className={cn(
                    "font-mono text-[11px] px-1.5 py-0.2 rounded-md tabular-nums",
                    isActive
                      ? "bg-white/20 text-white"
                      : "bg-slate-100 dark:bg-surface-container text-slate-500 dark:text-slate-400"
                  )}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Results Count */}
      {(query.trim() !== "" || activeCategory !== "All") && filteredFaqs.length > 0 && (
        <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 px-1">
          <span>
            Showing <strong className="text-[#161616] dark:text-slate-200 tabular-nums">{filteredFaqs.length}</strong>{" "}
            {filteredFaqs.length === 1 ? "question" : "questions"}
            {activeCategory !== "All" ? ` in ${activeCategory}` : ""}
            {query.trim() ? ` matching "${query.trim()}"` : ""}
          </span>
          <button
            type="button"
            onClick={handleReset}
            className="inline-flex items-center gap-1 text-[#2563EB] dark:text-blue-400 hover:underline font-medium"
          >
            <RotateCcw className="size-3" />
            <span>Reset</span>
          </button>
        </div>
      )}

      {/* FAQ Accordion or Empty Search State */}
      {filteredFaqs.length > 0 ? (
        <FaqAccordion
          items={filteredFaqs}
          showCategoryBadge={activeCategory === "All"}
        />
      ) : (
        <div className="rounded-2xl border border-slate-200/90 dark:border-white/[0.08] bg-white dark:bg-surface-container-lowest/90 p-8 sm:p-12 text-center flex flex-col items-center gap-4 shadow-card-elevation dark:shadow-sm">
          <div className="w-12 h-12 rounded-xl bg-slate-100 dark:bg-surface-container flex items-center justify-center text-slate-500 dark:text-slate-400">
            <SearchX className="size-6" />
          </div>
          <div className="space-y-1.5 max-w-md">
            <h2 className="text-base sm:text-lg font-semibold text-[#161616] dark:text-white">
              No matching questions found
            </h2>
            <p className="text-sm text-slate-600 dark:text-on-surface-variant leading-relaxed">
              We couldn&apos;t find any FAQs matching{" "}
              {query.trim() ? (
                <span className="font-medium text-[#161616] dark:text-slate-200">
                  &ldquo;{query.trim()}&rdquo;
                </span>
              ) : (
                "your current filter"
              )}
              . Try another keyword or reset your filters.
            </p>
          </div>
          <button
            type="button"
            onClick={handleReset}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white text-xs sm:text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:ring-offset-2 dark:focus-visible:ring-offset-[#090D16]"
          >
            <RotateCcw className="size-3.5" />
            <span>Clear search &amp; filters</span>
          </button>
        </div>
      )}

      {/* Contact Support CTA */}
      <div className="rounded-2xl border border-slate-200/90 dark:border-white/[0.08] bg-white dark:bg-surface-container-lowest/90 p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-5 shadow-card-elevation dark:shadow-sm">
        <div className="flex items-start gap-4">
          <div className="w-11 h-11 rounded-xl bg-blue-50 dark:bg-blue-500/15 border border-blue-100 dark:border-blue-500/20 text-[#2563EB] dark:text-blue-400 flex items-center justify-center shrink-0">
            <MessageSquare className="size-5" />
          </div>
          <div className="space-y-1">
            <h2 className="text-base sm:text-lg font-bold text-[#161616] dark:text-white">
              Still have questions?
            </h2>
            <p className="text-sm text-slate-600 dark:text-on-surface-variant leading-relaxed">
              Can&apos;t find the answer you&apos;re looking for? Reach out to our support team and we&apos;ll help you out.
            </p>
          </div>
        </div>
        <Link
          href="/contact"
          className="shrink-0 inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#2563EB] hover:bg-blue-700 dark:bg-blue-600 dark:hover:bg-blue-500 text-white text-sm font-semibold shadow-glow-blue transition-all hover:scale-[1.01] active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:ring-offset-2 dark:focus-visible:ring-offset-[#090D16]"
        >
          <span>Contact Support</span>
          <ArrowRight className="size-4" />
        </Link>
      </div>
    </div>
  );
}
