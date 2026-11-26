"use client";

import React, { useId, useRef, useState } from "react";
import { ChevronDown } from "lucide-react";
import type { FaqItem } from "@/config/faqs";
import { cn } from "@/lib/utils";

interface FaqAccordionProps {
  items: readonly FaqItem[];
  /** Show category pill next to the question (useful on full FAQ directory) */
  showCategoryBadge?: boolean;
  /** Optional ID of the item to open by default */
  defaultOpenId?: string | null;
  className?: string;
}

export function FaqAccordion({
  items,
  showCategoryBadge = false,
  defaultOpenId = null,
  className,
}: FaqAccordionProps) {
  const [openId, setOpenId] = useState<string | null>(defaultOpenId);
  const instanceId = useId();
  const triggerRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const toggleItem = (id: string) => {
    setOpenId((prev) => (prev === id ? null : id));
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, index: number) => {
    const count = items.length;
    if (count === 0) return;

    let nextIndex: number | null = null;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      nextIndex = (index + 1) % count;
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      nextIndex = (index - 1 + count) % count;
    } else if (e.key === "Home") {
      e.preventDefault();
      nextIndex = 0;
    } else if (e.key === "End") {
      e.preventDefault();
      nextIndex = count - 1;
    }

    if (nextIndex !== null) {
      triggerRefs.current[nextIndex]?.focus();
    }
  };

  return (
    <div className={cn("flex flex-col gap-3", className)}>
      {items.map((item, index) => {
        const isOpen = openId === item.id;
        const triggerId = `${instanceId}-trigger-${item.id}`;
        const panelId = `${instanceId}-panel-${item.id}`;

        return (
          <div
            key={item.id}
            className={cn(
              "rounded-xl border bg-white dark:bg-surface-container-lowest/90 transition-colors duration-200",
              isOpen
                ? "border-[#2563EB]/40 dark:border-blue-500/40 shadow-card-elevation dark:shadow-sm"
                : "border-slate-200/90 dark:border-white/[0.08] hover:border-slate-300 dark:hover:border-white/20"
            )}
          >
            <h3 className="m-0">
              <button
                ref={(el) => {
                  triggerRefs.current[index] = el;
                }}
                id={triggerId}
                type="button"
                aria-expanded={isOpen}
                aria-controls={panelId}
                onClick={() => toggleItem(item.id)}
                onKeyDown={(e) => handleKeyDown(e, index)}
                className="w-full flex items-center justify-between gap-4 px-5 py-4 sm:px-6 sm:py-[18px] text-left rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:ring-offset-2 dark:focus-visible:ring-offset-[#090D16] transition-colors"
              >
                <div className="flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-3 min-w-0">
                  <span
                    className={cn(
                      "text-[15px] sm:text-base font-semibold leading-snug transition-colors duration-200",
                      isOpen
                        ? "text-[#2563EB] dark:text-blue-400"
                        : "text-[#161616] dark:text-slate-100"
                    )}
                  >
                    {item.question}
                  </span>
                  {showCategoryBadge && (
                    <span className="inline-flex w-fit shrink-0 items-center px-2 py-0.5 rounded-md text-[11px] font-mono font-medium bg-slate-100 dark:bg-surface-container-high/80 text-slate-600 dark:text-slate-300 border border-slate-200/80 dark:border-white/[0.06]">
                      {item.category}
                    </span>
                  )}
                </div>
                <span
                  aria-hidden="true"
                  className={cn(
                    "shrink-0 w-7 h-7 rounded-lg flex items-center justify-center transition-colors duration-200",
                    isOpen
                      ? "bg-blue-50 dark:bg-blue-500/15 text-[#2563EB] dark:text-blue-400"
                      : "bg-slate-100/80 dark:bg-surface-container text-slate-500 dark:text-slate-400"
                  )}
                >
                  <ChevronDown
                    className={cn(
                      "size-4 transition-transform duration-200 ease-out motion-reduce:transition-none",
                      isOpen && "rotate-180"
                    )}
                  />
                </span>
              </button>
            </h3>

            <div
              id={panelId}
              role="region"
              aria-labelledby={triggerId}
              className={cn(
                "grid transition-[grid-template-rows,opacity] duration-200 ease-out motion-reduce:transition-none",
                isOpen ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"
              )}
            >
              <div className="overflow-hidden">
                <div className="px-5 pb-4 sm:px-6 sm:pb-5 pt-0 text-sm text-slate-600 dark:text-on-surface-variant leading-relaxed border-t border-slate-100 dark:border-white/[0.05] mt-0.5 pt-3.5">
                  {item.answer}
                </div>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
