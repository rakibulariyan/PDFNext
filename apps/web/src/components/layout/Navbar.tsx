"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ChevronDown,
  Layers,
  Menu,
  Shield,
  User,
  X,
  ArrowRight,
  Zap,
  Server,
} from "lucide-react";
import { TOOLS, type ToolDefinition } from "@/config/tools";
import { TOOL_VISUALS } from "@/components/tools/tool-icons";
import { ThemeToggle } from "@/components/theme/ThemeToggle";
import { cn } from "@/lib/utils";

const MEGA_MENU_GROUPS: Array<{
  category: ToolDefinition["category"];
  label: string;
}> = [
  { category: "Organize", label: "Organize" },
  { category: "Convert", label: "Convert" },
  { category: "Edit", label: "Edit & Redact" },
  { category: "Optimize", label: "Optimize" },
  { category: "Security", label: "Security" },
];

export function Navbar() {
  const pathname = usePathname();
  const [isAuthenticated, setIsAuthenticated] = useState<boolean | null>(null);
  const [userRole, setUserRole] = useState<string | null>(null);
  const [megaMenuOpen, setMegaMenuOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const megaMenuRef = useRef<HTMLDivElement>(null);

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

  const isHome = pathname === "/";
  const isPricing = pathname === "/pricing";
  const isMerge = pathname === "/tools/merge-pdf";
  const isContact = pathname === "/contact";

  return (
    <header
      ref={megaMenuRef}
      className="sticky top-0 w-full z-50 backdrop-blur-xl bg-white/85 dark:bg-surface/80 border-b border-slate-200/80 dark:border-white/[0.08] shadow-[0_1px_2px_rgba(0,0,0,0.03)] dark:shadow-none transition-all"
    >
      <div className="h-14 sm:h-16 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-2 sm:gap-4">
        {/* Left: Brand & Primary Nav */}
        <div className="flex items-center gap-6 lg:gap-8 shrink-0">
          <Link
            href="/"
            className="flex items-center gap-2 sm:gap-2.5 shrink-0 group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-lg"
          >
            <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 dark:from-blue-500 dark:to-indigo-600 p-[1px] shadow-sm dark:shadow-glow-blue flex items-center justify-center">
              <div className="w-full h-full bg-white dark:bg-[#0D111D] rounded-[10px] sm:rounded-[11px] flex items-center justify-center shadow-inner dark:shadow-none">
                <Layers className="size-[18px] sm:size-5 text-blue-600 dark:text-blue-400 group-hover:scale-110 transition-transform" />
              </div>
            </div>
            <span className="font-bold text-base sm:text-lg tracking-tight text-slate-900 dark:bg-gradient-to-r dark:from-white dark:via-slate-100 dark:to-slate-400 dark:bg-clip-text dark:text-transparent">
              PDFFlow
            </span>
          </Link>

          <nav className="hidden md:flex items-center gap-1.5" aria-label="Main navigation">
            <button
              type="button"
              onClick={() => setMegaMenuOpen((prev) => !prev)}
              aria-expanded={megaMenuOpen}
              aria-controls="tools-mega-menu"
              className={cn(
                "inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-all",
                megaMenuOpen || isHome
                  ? "text-blue-700 bg-blue-50/80 border border-blue-200/60 shadow-sm dark:text-white dark:bg-white/[0.08] dark:border-white/10"
                  : "text-slate-600 hover:text-slate-900 hover:bg-slate-100/80 dark:text-on-surface-variant dark:hover:text-white dark:hover:bg-white/[0.04]"
              )}
            >
              <span>All Tools</span>
              <ChevronDown
                className={cn(
                  "size-3.5 transition-transform duration-150",
                  megaMenuOpen && "rotate-180"
                )}
              />
            </button>

            <Link
              href="/tools/merge-pdf"
              className={cn(
                "px-3.5 py-1.5 text-xs font-medium rounded-lg transition-all",
                isMerge
                  ? "text-blue-700 bg-blue-50/80 border border-blue-200/60 dark:text-white dark:bg-white/[0.08] dark:border-white/10"
                  : "text-slate-600 hover:text-slate-900 hover:bg-slate-100/80 dark:text-on-surface-variant dark:hover:text-white dark:hover:bg-white/[0.04]"
              )}
            >
              Merge PDF
            </Link>

            <Link
              href="/pricing"
              className={cn(
                "px-3.5 py-1.5 text-xs font-medium rounded-lg transition-all",
                isPricing
                  ? "text-blue-700 bg-blue-50/80 border border-blue-200/60 dark:text-white dark:bg-white/[0.08] dark:border-white/10"
                  : "text-slate-600 hover:text-slate-900 hover:bg-slate-100/80 dark:text-on-surface-variant dark:hover:text-white dark:hover:bg-white/[0.04]"
              )}
            >
              Pricing
            </Link>

            <Link
              href="/contact"
              className={cn(
                "px-3.5 py-1.5 text-xs font-medium rounded-lg transition-all",
                isContact
                  ? "text-blue-700 bg-blue-50/80 border border-blue-200/60 dark:text-white dark:bg-white/[0.08] dark:border-white/10"
                  : "text-slate-600 hover:text-slate-900 hover:bg-slate-100/80 dark:text-on-surface-variant dark:hover:text-white dark:hover:bg-white/[0.04]"
              )}
            >
              Support
            </Link>
          </nav>
        </div>

        {/* Right: Theme Switch, Auth, App Launcher, Mobile Menu */}
        <div className="flex items-center gap-1.5 sm:gap-3 shrink-0">
          <ThemeToggle className="hidden sm:inline-flex" />

          {isAuthenticated ? (
            <div className="flex items-center gap-2">
              {userRole === "admin" && (
                <Link
                  href="/admin"
                  className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.06] transition-colors"
                >
                  <Shield className="size-3.5 text-blue-600 dark:text-blue-400" />
                  <span>Admin</span>
                </Link>
              )}
              <Link
                href="/account"
                className="inline-flex items-center justify-center gap-1.5 px-3.5 sm:px-4 py-1.5 sm:py-2 rounded-xl text-white font-semibold text-xs sm:text-sm shadow-sm transition-all hover:scale-[1.02] active:scale-[0.98] bg-blue-600 hover:bg-blue-700 dark:hover:bg-blue-500"
              >
                <User className="size-3.5" />
                <span>Account</span>
              </Link>
            </div>
          ) : (
            <>
              <Link
                href="/login"
                className="text-xs sm:text-sm font-semibold text-slate-800 dark:text-on-surface-variant hover:text-slate-900 dark:hover:text-white transition-colors px-2.5 sm:px-3 py-1.5"
              >
                Login
              </Link>
              <Link
                href="/register"
                className="inline-flex items-center justify-center px-3.5 sm:px-5 py-1.5 sm:py-2 rounded-xl text-white font-bold text-xs sm:text-sm shadow-sm transition-all hover:scale-[1.02] active:scale-[0.98] bg-blue-600 hover:bg-blue-700 dark:hover:bg-blue-500"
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
            className="hidden sm:flex w-9 h-9 rounded-lg hover:bg-slate-100 dark:hover:bg-white/[0.08] items-center justify-center text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition-colors"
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
            className="md:hidden inline-flex items-center justify-center p-1.5 sm:p-2 rounded-lg text-slate-600 dark:text-on-surface-variant hover:bg-slate-100 dark:hover:bg-white/[0.06] hover:text-slate-900 dark:hover:text-white transition-colors"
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
          className="hidden md:block absolute left-0 right-0 top-full border-b border-slate-200/90 dark:border-white/[0.08] bg-white/95 dark:bg-[#0D111D]/95 backdrop-blur-2xl shadow-xl dark:shadow-[0_24px_48px_-12px_rgba(0,0,0,0.7)]"
        >
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
            <div className="flex items-center justify-between pb-4 mb-5 border-b border-slate-200/80 dark:border-white/[0.08]">
              <div className="flex items-center gap-3">
                <span className="font-mono text-xs font-semibold uppercase tracking-wider text-blue-700 dark:text-blue-400">
                  All 12 PDF Tools
                </span>
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  Client-first local execution & isolated server engines
                </span>
              </div>
              <Link
                href="/#tools-explorer"
                onClick={() => setMegaMenuOpen(false)}
                className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline"
              >
                <span>Open Tools Explorer</span>
                <ArrowRight className="size-3.5" />
              </Link>
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-5 gap-6">
              {MEGA_MENU_GROUPS.map((group) => {
                const groupTools = TOOLS.filter(
                  (t) => t.category === group.category
                );
                return (
                  <div key={group.category} className="flex flex-col gap-2.5">
                    <h3 className="font-mono text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 px-2">
                      {group.label}
                    </h3>
                    <div className="flex flex-col gap-1">
                      {groupTools.map((tool) => {
                        const visual = TOOL_VISUALS[tool.slug];
                        const Icon = visual?.icon;
                        return (
                          <Link
                            key={tool.slug}
                            href={`/tools/${tool.slug}`}
                            onClick={() => setMegaMenuOpen(false)}
                            className="group flex items-center gap-2.5 p-2 rounded-xl hover:bg-slate-100/80 dark:hover:bg-white/[0.06] transition-colors"
                          >
                            <div
                              className={cn(
                                "size-8 rounded-lg flex items-center justify-center text-white shrink-0 shadow-xs",
                                visual?.iconBg || "bg-blue-600"
                              )}
                            >
                              {Icon && <Icon className="size-4" />}
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5">
                                <span className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                                  {tool.name}
                                </span>
                              </div>
                              <div className="flex items-center gap-1 text-[10px] font-mono text-slate-500 dark:text-slate-400">
                                {tool.mode === "browser" ? (
                                  <>
                                    <Zap className="size-2.5 text-emerald-600 dark:text-emerald-400" />
                                    <span>Local</span>
                                  </>
                                ) : (
                                  <>
                                    <Server className="size-2.5 text-blue-600 dark:text-blue-400" />
                                    <span>Server</span>
                                  </>
                                )}
                              </div>
                            </div>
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
        <div className="md:hidden border-t border-slate-200/80 dark:border-white/[0.08] bg-white/95 dark:bg-[#0D111D]/95 backdrop-blur-xl max-h-[calc(100vh-3.5rem)] overflow-y-auto">
          <div className="px-4 py-4 space-y-5">
            <div className="flex items-center justify-between">
              <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Appearance
              </span>
              <ThemeToggle showLabel />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <Link
                href="/#tools-explorer"
                className="px-3 py-2 rounded-lg bg-slate-100 dark:bg-white/[0.06] text-xs font-semibold text-slate-900 dark:text-white text-center"
              >
                All Tools
              </Link>
              <Link
                href="/pricing"
                className="px-3 py-2 rounded-lg bg-slate-100 dark:bg-white/[0.06] text-xs font-semibold text-slate-900 dark:text-white text-center"
              >
                Pricing
              </Link>
              <Link
                href="/tools/edit-pdf"
                className="px-3 py-2 rounded-lg bg-blue-600 text-xs font-semibold text-white text-center"
              >
                Edit PDF
              </Link>
              <Link
                href="/contact"
                className="px-3 py-2 rounded-lg bg-slate-100 dark:bg-white/[0.06] text-xs font-semibold text-slate-900 dark:text-white text-center"
              >
                Support
              </Link>
            </div>

            <div className="space-y-2">
              <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 block">
                Quick Tools
              </span>
              <div className="grid grid-cols-2 gap-2">
                {TOOLS.map((tool) => {
                  const visual = TOOL_VISUALS[tool.slug];
                  const Icon = visual?.icon;
                  return (
                    <Link
                      key={tool.slug}
                      href={`/tools/${tool.slug}`}
                      className="flex items-center gap-2 p-2 rounded-xl border border-slate-200/80 dark:border-white/[0.08] bg-slate-50/60 dark:bg-white/[0.03]"
                    >
                      <div
                        className={cn(
                          "size-7 rounded-lg flex items-center justify-center text-white shrink-0",
                          visual?.iconBg || "bg-blue-600"
                        )}
                      >
                        {Icon && <Icon className="size-3.5" />}
                      </div>
                      <span className="text-xs font-medium text-slate-900 dark:text-white truncate">
                        {tool.name}
                      </span>
                    </Link>
                  );
                })}
              </div>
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
