"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ChevronDown,
  Layers,
  Menu,
  Shield,
  User,
  X,
} from "lucide-react";
import {
  TOOLS,
  CONVERT_TO_PDF_SLUGS,
  CONVERT_FROM_PDF_SLUGS,
  OPTIMIZE_PDF_SLUGS,
} from "@/config/tools";
import { TOOL_VISUALS } from "@/components/tools/tool-icons";
import { ThemeToggle } from "@/components/theme/ThemeToggle";
import { cn } from "@/lib/utils";

const MEGA_MENU_COLUMNS: Array<{
  id: string;
  label: string;
  slugs: readonly string[];
}> = [
  {
    id: "organize",
    label: "Organize PDF",
    slugs: ["merge-pdf", "split-pdf", "organize-pages"],
  },
  {
    id: "optimize",
    label: "Optimize PDF",
    slugs: OPTIMIZE_PDF_SLUGS,
  },
  {
    id: "convert-to",
    label: "Convert to PDF",
    slugs: CONVERT_TO_PDF_SLUGS,
  },
  {
    id: "convert-from",
    label: "Convert from PDF",
    slugs: CONVERT_FROM_PDF_SLUGS,
  },
  {
    id: "edit",
    label: "Edit PDF",
    slugs: ["edit-pdf", "watermark-pdf", "page-numbers", "edit-metadata"],
  },
  {
    id: "security",
    label: "PDF Security",
    slugs: ["protect-pdf", "unlock-pdf"],
  },
];

export function Navbar() {
  const pathname = usePathname();
  const [isAuthenticated, setIsAuthenticated] = useState<boolean | null>(null);
  const [userRole, setUserRole] = useState<string | null>(null);
  const [megaMenuOpen, setMegaMenuOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [expandedMobileGroup, setExpandedMobileGroup] = useState<string | null>("organize");
  const [pointerLeftPx, setPointerLeftPx] = useState<number | null>(null);
  const megaMenuRef = useRef<HTMLDivElement>(null);
  const allToolsTriggerRef = useRef<HTMLButtonElement>(null);
  const megaMenuPanelRef = useRef<HTMLDivElement>(null);
  const hoverCloseTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const updatePointerPosition = useCallback(() => {
    const triggerEl = allToolsTriggerRef.current;
    const panelEl = megaMenuPanelRef.current;
    if (!triggerEl || !panelEl) return;

    const triggerRect = triggerEl.getBoundingClientRect();
    const panelRect = panelEl.getBoundingClientRect();
    if (panelRect.width === 0) return;

    const triggerCenterX = triggerRect.left + triggerRect.width / 2;
    const rawOffset = triggerCenterX - panelRect.left;
    const clampedOffset = Math.max(24, Math.min(panelRect.width - 24, rawOffset));
    setPointerLeftPx(clampedOffset);
  }, []);

  useLayoutEffect(() => {
    if (!megaMenuOpen) return;
    updatePointerPosition();

    window.addEventListener("resize", updatePointerPosition);
    const panelEl = megaMenuPanelRef.current;
    const resizeObserver =
      typeof ResizeObserver !== "undefined" && panelEl
        ? new ResizeObserver(updatePointerPosition)
        : null;
    if (resizeObserver && panelEl) {
      resizeObserver.observe(panelEl);
    }

    return () => {
      window.removeEventListener("resize", updatePointerPosition);
      resizeObserver?.disconnect();
    };
  }, [megaMenuOpen, updatePointerPosition]);

  const openMegaMenu = () => {
    if (hoverCloseTimerRef.current) {
      clearTimeout(hoverCloseTimerRef.current);
      hoverCloseTimerRef.current = null;
    }
    setMegaMenuOpen(true);
  };

  const scheduleCloseMegaMenu = () => {
    if (hoverCloseTimerRef.current) clearTimeout(hoverCloseTimerRef.current);
    hoverCloseTimerRef.current = setTimeout(() => {
      setMegaMenuOpen(false);
    }, 120);
  };

  useEffect(() => {
    fetch("/api/v1/auth/me", { credentials: "include" })
      .then(async (res) => {
        if (res.ok) {
          setIsAuthenticated(true);
          const data = await res.json().catch(() => null);
          if (data?.role) setUserRole(data.role);
        } else {
          setIsAuthenticated(false);
        }
      })
      .catch(() => setIsAuthenticated(false));
  }, [pathname]);

  useEffect(() => {
    setMegaMenuOpen(false);
    setMobileMenuOpen(false);
  }, [pathname]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (
        megaMenuRef.current &&
        !megaMenuRef.current.contains(e.target as Node)
      ) {
        setMegaMenuOpen(false);
      }
    };
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setMegaMenuOpen(false);
        setMobileMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    window.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      window.removeEventListener("keydown", handleEscape);
    };
  }, []);

  const isMerge = pathname === "/tools/merge-pdf";
  const isSplit = pathname === "/tools/split-pdf";
  const isCompress = pathname === "/tools/compress-pdf";
  const isPricing = pathname === "/pricing";
  const isTools =
    (pathname === "/tools" || pathname.startsWith("/tools/")) &&
    !isMerge &&
    !isSplit &&
    !isCompress;

  return (
    <header
      ref={megaMenuRef}
      className="sticky top-0 w-full z-50 backdrop-blur-xl bg-white/90 dark:bg-[#0D111D]/85 border-b border-slate-200/80 dark:border-white/[0.08] shadow-[0_1px_2px_rgba(0,0,0,0.03)] dark:shadow-none transition-all"
    >
      <div className="h-[76px] lg:h-20 w-full px-5 sm:px-6 md:px-8 xl:px-10 flex items-center justify-between gap-4">
        {/* Left: Brand & Primary Nav */}
        <div className="flex items-center gap-6 lg:gap-8 xl:gap-10 shrink-0">
          <Link
            href="/"
            className="flex items-center gap-2.5 sm:gap-3 shrink-0 group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-lg"
          >
            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 dark:from-blue-500 dark:to-indigo-600 p-[1px] shadow-sm dark:shadow-glow-blue flex items-center justify-center">
              <div className="w-full h-full bg-white dark:bg-[#0D111D] rounded-[11px] flex items-center justify-center shadow-inner dark:shadow-none">
                <Layers className="size-5 text-blue-600 dark:text-blue-400 group-hover:scale-110 transition-transform" />
              </div>
            </div>
            <span className="font-bold text-lg sm:text-xl tracking-tight text-slate-900 dark:bg-gradient-to-r dark:from-white dark:via-slate-100 dark:to-slate-400 dark:bg-clip-text dark:text-transparent">
              PDFFlow
            </span>
          </Link>

          <nav className="hidden md:flex items-center gap-5 lg:gap-7" aria-label="Main navigation">
            {[
              { href: "/tools/merge-pdf", label: "Merge PDF", active: isMerge },
              { href: "/tools/split-pdf", label: "Split PDF", active: isSplit },
              { href: "/tools/compress-pdf", label: "Compress PDF", active: isCompress },
              { href: "/pricing", label: "Pricing", active: isPricing },
            ].map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "group relative inline-flex items-center py-1 text-[15px] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:ring-offset-2 dark:focus-visible:ring-offset-[#0D111D] rounded-md whitespace-nowrap",
                  item.active
                    ? "text-[#2563EB] dark:text-blue-400 font-semibold"
                    : "text-[#161616] dark:text-slate-200 font-medium hover:text-[#2563EB] dark:hover:text-blue-400"
                )}
              >
                <span className="relative pb-1">
                  <span>{item.label}</span>
                  <span
                    aria-hidden="true"
                    className={cn(
                      "absolute bottom-0 left-0 right-0 h-[2px] bg-[#2563EB] dark:bg-blue-400 rounded-full origin-center transition-transform [transition-duration:250ms] ease-out pointer-events-none",
                      item.active
                        ? "scale-x-100"
                        : "scale-x-0 group-hover:scale-x-100 group-focus-visible:scale-x-100"
                    )}
                  />
                </span>
              </Link>
            ))}

            <div
              onMouseEnter={openMegaMenu}
              onMouseLeave={scheduleCloseMegaMenu}
              className="relative flex items-center"
            >
              <button
                ref={allToolsTriggerRef}
                type="button"
                onClick={() => setMegaMenuOpen((prev) => !prev)}
                aria-expanded={megaMenuOpen}
                aria-controls="tools-mega-menu"
                className={cn(
                  "group relative inline-flex items-center gap-1.5 py-1 text-[15px] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:ring-offset-2 dark:focus-visible:ring-offset-[#0D111D] rounded-md cursor-pointer whitespace-nowrap",
                  isTools || megaMenuOpen
                    ? "text-[#2563EB] dark:text-blue-400 font-semibold"
                    : "text-[#161616] dark:text-slate-200 font-medium hover:text-[#2563EB] dark:hover:text-blue-400"
                )}
              >
                <span className="relative flex items-center gap-1.5 pb-1">
                  <span>All Tools</span>
                  <ChevronDown
                    className={cn(
                      "size-4 transition-transform duration-150 text-current",
                      megaMenuOpen && "rotate-180"
                    )}
                  />
                  <span
                    aria-hidden="true"
                    className={cn(
                      "absolute bottom-0 left-0 right-0 h-[2px] bg-[#2563EB] dark:bg-blue-400 rounded-full origin-center transition-transform [transition-duration:250ms] ease-out pointer-events-none",
                      isTools
                        ? "scale-x-100"
                        : "scale-x-0 group-hover:scale-x-100 group-focus-visible:scale-x-100"
                    )}
                  />
                </span>
              </button>
            </div>
          </nav>
        </div>

        {/* Right: Theme Switch, Auth, App Launcher, Mobile Menu */}
        <div className="flex items-center gap-2 sm:gap-3 lg:gap-4 shrink-0">
          <ThemeToggle className="hidden sm:inline-flex size-10 rounded-xl" />

          {isAuthenticated ? (
            <div className="flex items-center gap-2.5">
              {userRole === "admin" && (
                <Link
                  href="/admin"
                  className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-[14px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.06] transition-colors"
                >
                  <Shield className="size-4 text-blue-600 dark:text-blue-400" />
                  <span>Admin</span>
                </Link>
              )}
              <Link
                href="/account"
                className="inline-flex items-center justify-center gap-1.5 px-4 sm:px-5 py-2 sm:py-2.5 rounded-xl text-white font-semibold text-[15px] shadow-sm transition-all hover:scale-[1.02] active:scale-[0.98] bg-blue-600 hover:bg-blue-700 dark:hover:bg-blue-500"
              >
                <User className="size-4" />
                <span>Account</span>
              </Link>
            </div>
          ) : (
            <>
              <Link
                href="/login"
                className="text-[15px] font-semibold text-slate-700 dark:text-slate-200 hover:text-slate-900 dark:hover:text-white transition-colors px-3 sm:px-3.5 py-2 rounded-xl hover:bg-slate-100/80 dark:hover:bg-white/[0.05]"
              >
                Login
              </Link>
              <Link
                href="/register"
                className="inline-flex items-center justify-center px-4 sm:px-5 py-2 sm:py-2.5 rounded-xl text-white font-semibold text-[15px] shadow-sm transition-all hover:scale-[1.02] active:scale-[0.98] bg-blue-600 hover:bg-blue-700 dark:hover:bg-blue-500"
              >
                Sign up
              </Link>
            </>
          )}

          {/* 9-Dot App Launcher Button */}
          <button
            type="button"
            onClick={() => setMegaMenuOpen((prev) => !prev)}
            aria-label="Open tools launcher"
            aria-expanded={megaMenuOpen}
            className="hidden sm:flex size-10 rounded-xl hover:bg-slate-100 dark:hover:bg-white/[0.08] items-center justify-center text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition-colors"
          >
            <svg
              width="18"
              height="18"
              viewBox="0 0 18 18"
              fill="currentColor"
              xmlns="http://www.w3.org/2000/svg"
            >
              <circle cx="3" cy="3" r="1.6" />
              <circle cx="9" cy="3" r="1.6" />
              <circle cx="15" cy="3" r="1.6" />
              <circle cx="3" cy="9" r="1.6" />
              <circle cx="9" cy="9" r="1.6" />
              <circle cx="15" cy="9" r="1.6" />
              <circle cx="3" cy="15" r="1.6" />
              <circle cx="9" cy="15" r="1.6" />
              <circle cx="15" cy="15" r="1.6" />
            </svg>
          </button>

          {/* Mobile Hamburger */}
          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-label={mobileMenuOpen ? "Close menu" : "Open menu"}
            aria-expanded={mobileMenuOpen}
            className="md:hidden inline-flex items-center justify-center size-10 rounded-xl text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/[0.06] hover:text-slate-900 dark:hover:text-white transition-colors"
          >
            {mobileMenuOpen ? (
              <X className="size-5" />
            ) : (
              <Menu className="size-5" />
            )}
          </button>
        </div>
      </div>

      {/* Desktop Mega Menu */}
      {megaMenuOpen && (
        <div
          id="tools-mega-menu"
          onMouseEnter={openMegaMenu}
          onMouseLeave={scheduleCloseMegaMenu}
          className="hidden md:block absolute left-1/2 -translate-x-1/2 top-full pt-2.5 w-[96vw] max-w-[1800px] z-50"
        >
          <div
            ref={megaMenuPanelRef}
            className="relative rounded-2xl bg-white dark:bg-[#0D111D] border border-slate-200/90 dark:border-white/[0.1] shadow-[0_20px_50px_-12px_rgba(15,23,42,0.16)] dark:shadow-[0_24px_56px_-12px_rgba(0,0,0,0.8)] p-8 lg:p-9"
          >
            {/* Dynamic Pointer / Notch aligned to All Tools trigger center */}
            {pointerLeftPx !== null && (
              <div
                aria-hidden="true"
                style={{ left: `${pointerLeftPx}px` }}
                className="absolute -top-[7px] -translate-x-1/2 w-3.5 h-3.5 rotate-45 bg-white dark:bg-[#0D111D] border-l border-t border-slate-200/90 dark:border-white/[0.1]"
              />
            )}

            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-5 xl:gap-7">
              {MEGA_MENU_COLUMNS.map((col) => {
                const colTools = col.slugs
                  .map((slug) => TOOLS.find((t) => t.slug === slug))
                  .filter((t): t is NonNullable<typeof t> => Boolean(t));

                return (
                  <div key={col.id} className="flex flex-col min-w-0">
                    <h3 className="text-[14px] xl:text-[15px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400 mb-3.5 px-2.5">
                      {col.label}
                    </h3>
                    <div className="flex flex-col gap-2">
                      {colTools.map((tool) => {
                        const visual = TOOL_VISUALS[tool.slug];
                        const Icon = visual?.icon;
                        return (
                          <Link
                            key={tool.slug}
                            href={`/tools/${tool.slug}`}
                            onClick={() => setMegaMenuOpen(false)}
                            className="group flex items-center gap-3 min-h-[42px] px-2.5 py-2 rounded-lg hover:bg-blue-50/80 dark:hover:bg-blue-500/10 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
                          >
                            <div
                              className={cn(
                                "w-6 h-6 rounded-md flex items-center justify-center text-white shrink-0",
                                visual?.iconBg || "bg-[#2563EB]"
                              )}
                            >
                              {Icon && <Icon className="size-3.5" />}
                            </div>
                            <span className="text-[15px] font-medium text-[#161616] dark:text-slate-200 group-hover:text-[#2563EB] dark:group-hover:text-blue-400 transition-colors duration-150 leading-snug">
                              {tool.name}
                            </span>
                          </Link>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="md:hidden border-t border-slate-200/80 dark:border-white/[0.08] bg-white dark:bg-[#0D111D] max-h-[calc(100vh-4.75rem)] overflow-y-auto">
          <div className="px-4 py-4 space-y-5">
            <div className="flex items-center justify-between">
              <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Appearance
              </span>
              <ThemeToggle showLabel />
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              <Link
                href="/tools/merge-pdf"
                onClick={() => setMobileMenuOpen(false)}
                className="px-3 py-2.5 rounded-lg bg-[#2563EB] text-xs font-semibold text-white text-center"
              >
                Merge PDF
              </Link>
              <Link
                href="/tools/split-pdf"
                onClick={() => setMobileMenuOpen(false)}
                className="px-3 py-2.5 rounded-lg bg-slate-100 dark:bg-white/[0.06] text-xs font-semibold text-[#161616] dark:text-white text-center"
              >
                Split PDF
              </Link>
              <Link
                href="/tools/compress-pdf"
                onClick={() => setMobileMenuOpen(false)}
                className="px-3 py-2.5 rounded-lg bg-slate-100 dark:bg-white/[0.06] text-xs font-semibold text-[#161616] dark:text-white text-center"
              >
                Compress PDF
              </Link>
              <Link
                href="/pricing"
                onClick={() => setMobileMenuOpen(false)}
                className="px-3 py-2.5 rounded-lg bg-slate-100 dark:bg-white/[0.06] text-xs font-semibold text-[#161616] dark:text-white text-center"
              >
                Pricing
              </Link>
              <Link
                href="/#tools-explorer"
                onClick={() => setMobileMenuOpen(false)}
                className="col-span-2 sm:col-span-1 px-3 py-2.5 rounded-lg bg-slate-100 dark:bg-white/[0.06] text-xs font-semibold text-[#161616] dark:text-white text-center"
              >
                All Tools
              </Link>
            </div>

            {/* Expandable Tool Categories */}
            <div className="space-y-2">
              {MEGA_MENU_COLUMNS.map((col) => {
                const isExpanded = expandedMobileGroup === col.id;
                const colTools = col.slugs
                  .map((slug) => TOOLS.find((t) => t.slug === slug))
                  .filter((t): t is NonNullable<typeof t> => Boolean(t));

                return (
                  <div
                    key={col.id}
                    className="rounded-xl border border-slate-200/80 dark:border-white/[0.08] overflow-hidden"
                  >
                    <button
                      type="button"
                      aria-expanded={isExpanded}
                      onClick={() =>
                        setExpandedMobileGroup((prev) =>
                          prev === col.id ? null : col.id
                        )
                      }
                      className="w-full flex items-center justify-between px-3.5 py-2.5 text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-300 bg-slate-50/70 dark:bg-white/[0.03]"
                    >
                      <span>{col.label}</span>
                      <ChevronDown
                        className={cn(
                          "size-4 transition-transform duration-150",
                          isExpanded && "rotate-180"
                        )}
                      />
                    </button>
                    {isExpanded && (
                      <div className="p-2 space-y-1 bg-white dark:bg-[#0D111D]">
                        {colTools.map((tool) => {
                          const visual = TOOL_VISUALS[tool.slug];
                          const Icon = visual?.icon;
                          return (
                            <Link
                              key={tool.slug}
                              href={`/tools/${tool.slug}`}
                              onClick={() => setMobileMenuOpen(false)}
                              className="flex items-center gap-3 min-h-[42px] px-2.5 py-2 rounded-lg hover:bg-blue-50/80 dark:hover:bg-blue-500/10 text-[#161616] dark:text-slate-200 hover:text-[#2563EB] dark:hover:text-blue-400 transition-colors"
                            >
                              <div
                                className={cn(
                                  "w-6 h-6 rounded-md flex items-center justify-center text-white shrink-0",
                                  visual?.iconBg || "bg-[#2563EB]"
                                )}
                              >
                                {Icon && <Icon className="size-3.5" />}
                              </div>
                              <span className="text-sm font-medium">{tool.name}</span>
                            </Link>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {isAuthenticated && userRole === "admin" && (
              <Link
                href="/admin"
                className="flex items-center justify-center gap-2 w-full py-2.5 rounded-xl border border-slate-200 dark:border-white/10 text-xs font-semibold text-slate-900 dark:text-white"
              >
                <Shield className="size-4 text-blue-600 dark:text-blue-400" />
                <span>Admin Portal</span>
              </Link>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
