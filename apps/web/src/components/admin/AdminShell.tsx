"use client";

import React, { useMemo, useState } from "react";
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Bell,
  ChevronRight,
  Clock,
  CreditCard,
  Database,
  FileText,
  Gauge,
  Gift,
  HardDrive,
  Headphones,
  HeartPulse,
  KeyRound,
  Layers,
  Lock,
  LogOut,
  Mail,
  Menu,
  MessageSquare,
  PanelLeftClose,
  PanelLeftOpen,
  Receipt,
  RefreshCw,
  Search,
  Settings,
  Shield,
  Sliders,
  Tag,
  TrendingUp,
  UserCheck,
  Users,
  Webhook,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { ThemeToggle } from "@/components/theme/ThemeToggle";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { AdminBackdrop } from "@/components/admin/AdminBackdrop";
import { PdfNextIcon } from "@/components/brand/PdfNextLogo";
import type { AdminModuleId, AdminUserProfile } from "@/components/admin/admin-types";

export interface NavItemConfig {
  id: AdminModuleId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: number | string;
}

export interface NavGroupConfig {
  group: string;
  items: NavItemConfig[];
}

interface AdminShellProps {
  activeModule: AdminModuleId;
  onSelectModule: (id: AdminModuleId) => void;
  adminUser: AdminUserProfile | null;
  globalSearch: string;
  onGlobalSearchChange: (value: string) => void;
  onRefresh: () => void;
  refreshing?: boolean;
  onLogout: () => void;
  counts: {
    users: number;
    tools: number;
    jobs: number;
    failedJobs: number;
    openTickets: number;
    auditLogs: number;
  };
  children: React.ReactNode;
}

export function AdminShell({
  activeModule,
  onSelectModule,
  adminUser,
  globalSearch,
  onGlobalSearchChange,
  onRefresh,
  refreshing = false,
  onLogout,
  counts,
  children,
}: AdminShellProps) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const navGroups: NavGroupConfig[] = useMemo(
    () => [
      {
        group: "Overview",
        items: [
          { id: "overview", label: "Dashboard", icon: Activity },
          { id: "analytics", label: "Analytics", icon: BarChart3 },
        ],
      },
      {
        group: "Users & Access",
        items: [
          { id: "users", label: "User Management", icon: Users, badge: counts.users || undefined },
          { id: "roles", label: "Roles & Permissions", icon: UserCheck },
        ],
      },
      {
        group: "PDF Operations",
        items: [
          { id: "tools", label: "PDF Tools Management", icon: Layers, badge: counts.tools || undefined },
          { id: "jobs", label: "Processing Jobs", icon: FileText, badge: counts.jobs || undefined },
          { id: "failed-jobs", label: "Failed Jobs", icon: AlertTriangle, badge: counts.failedJobs || undefined },
        ],
      },
      {
        group: "Billing & Revenue",
        items: [
          { id: "plans", label: "Subscription Plans", icon: CreditCard },
          { id: "tool-limits", label: "Tool Limits & Quotas", icon: Gauge },
          { id: "coupons", label: "Coupons & Discounts", icon: Tag },
          { id: "campaigns", label: "Marketing Campaigns", icon: Gift },
          { id: "payments", label: "Payments", icon: Receipt },
          { id: "revenue", label: "Revenue Reports", icon: TrendingUp },
          { id: "billing-settings", label: "Billing Settings", icon: Settings },
        ],
      },
      {
        group: "Support & Content",
        items: [
          { id: "support-overview", label: "Support Management", icon: Headphones },
          { id: "support-messages", label: "Contact Messages", icon: MessageSquare, badge: counts.openTickets || undefined },
          { id: "support-templates", label: "Email Templates", icon: Mail },
          { id: "support-settings", label: "Email Settings", icon: Sliders },
          { id: "email-automations", label: "Email Queue & Automations", icon: Mail },
          { id: "support-logs", label: "Notification Logs", icon: Bell },
          { id: "legal-content", label: "Legal Content", icon: FileText },
        ],
      },
      {
        group: "Security & Audit",
        items: [
          { id: "security", label: "2FA Security", icon: KeyRound },
          { id: "logs", label: "Audit Logs", icon: Clock, badge: counts.auditLogs || undefined },
        ],
      },
      {
        group: "System",
        items: [
          { id: "settings-general", label: "General Settings", icon: Settings },
          { id: "settings-api", label: "API Settings", icon: Webhook },
          { id: "settings-storage", label: "Storage Settings", icon: HardDrive },
          { id: "system-health", label: "System Health", icon: HeartPulse },
        ],
      },
    ],
    [counts]
  );

  const activeMeta = useMemo(() => {
    for (const g of navGroups) {
      const found = g.items.find((i) => i.id === activeModule);
      if (found) return { group: g.group, item: found };
    }
    return { group: "Overview", item: { id: "overview" as AdminModuleId, label: "Dashboard", icon: Activity } };
  }, [navGroups, activeModule]);

  const handleNavClick = (id: AdminModuleId) => {
    onSelectModule(id);
    setMobileOpen(false);
  };

  const renderSidebarContent = (isCollapsed: boolean) => (
    <div className="flex h-full flex-col gap-4">
      {/* Brand */}
      <div className={cn("flex items-center gap-3 px-2 pt-1", isCollapsed && "justify-center px-0")}>
        <PdfNextIcon size="sm" theme="auto" />
        {!isCollapsed && (
          <div className="flex flex-col min-w-0">
            <span className="text-sm font-bold tracking-tight text-[#111827] dark:text-[#F8FAFC] truncate">
              PDFNext
            </span>
            <span className="text-[10px] font-semibold uppercase tracking-wider text-[#0866D9] dark:text-[#35B8FF]">
              Admin Console
            </span>
          </div>
        )}
      </div>

      {/* Navigation Groups */}
      <nav aria-label="Admin navigation" className="admin-sidebar-scroll flex-1 overflow-y-auto pr-1.5 flex flex-col gap-4">
        {navGroups.map((group) => (
          <div key={group.group} className="flex flex-col gap-1">
            {!isCollapsed && (
              <p className="px-2.5 text-[10px] font-semibold uppercase tracking-wider text-[#64748B] dark:text-[#94A3B8]">
                {group.group}
              </p>
            )}
            <div className="flex flex-col gap-0.5">
              {group.items.map((item) => {
                const Icon = item.icon;
                const isActive = activeModule === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    title={isCollapsed ? item.label : undefined}
                    onClick={() => handleNavClick(item.id)}
                    className={cn(
                      "group flex items-center justify-between gap-2.5 rounded-xl px-2.5 py-2 text-xs font-medium transition-all motion-reduce:transition-none",
                      isCollapsed && "justify-center px-2",
                      isActive
                        ? "bg-[#2563EB]/14 dark:bg-[#3B82F6]/20 text-[#2563EB] dark:text-blue-300 border border-[#2563EB]/25 dark:border-[#3B82F6]/30 shadow-xs font-semibold"
                        : "text-[#64748B] dark:text-[#94A3B8] hover:text-[#111827] dark:hover:text-[#F8FAFC] hover:bg-white/60 dark:hover:bg-white/[0.06] border border-transparent"
                    )}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <Icon
                        className={cn(
                          "size-4 shrink-0",
                          isActive
                            ? "text-[#2563EB] dark:text-[#3B82F6]"
                            : "text-[#64748B] dark:text-[#94A3B8] group-hover:text-[#111827] dark:group-hover:text-[#F8FAFC]"
                        )}
                      />
                      {!isCollapsed && <span className="truncate">{item.label}</span>}
                    </span>
                    {!isCollapsed && item.badge !== undefined && (
                      <span
                        className={cn(
                          "rounded-full px-1.5 py-0.5 text-[10px] font-semibold tabular-nums",
                          item.id === "failed-jobs" && Number(item.badge) > 0
                            ? "bg-red-500/15 text-red-600 dark:text-red-400"
                            : isActive
                            ? "bg-[#2563EB]/15 text-[#2563EB] dark:text-blue-300"
                            : "bg-slate-200/70 dark:bg-white/10 text-[#64748B] dark:text-[#94A3B8]"
                        )}
                      >
                        {item.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      {/* Bottom security status */}
      {!isCollapsed && (
        <div className="rounded-xl bg-white/50 dark:bg-white/[0.04] border border-white/60 dark:border-white/10 p-2.5 flex items-center gap-2.5">
          <div className="size-7 rounded-lg bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
            <Lock className="size-3.5" />
          </div>
          <div className="min-w-0">
            <p className="text-[11px] font-semibold text-[#111827] dark:text-[#F8FAFC] truncate">
              RBAC Protected
            </p>
            <p className="text-[10px] text-[#64748B] dark:text-[#94A3B8] truncate">
              {adminUser?.totp_enabled ? "2FA Active" : "2FA Recommended"}
            </p>
          </div>
        </div>
      )}
    </div>
  );

  return (
    <div className="relative min-h-screen flex flex-col">
      <AdminBackdrop />

      {/* Mobile Drawer */}
      <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
        <SheetContent className="p-4">
          <SheetTitle className="sr-only">Admin Navigation</SheetTitle>
          {renderSidebarContent(false)}
        </SheetContent>
      </Sheet>

      <div className="relative z-10 flex flex-1 gap-4 p-3 sm:p-4 lg:p-5 max-w-[1600px] w-full mx-auto">
        {/* Desktop Floating Glass Sidebar */}
        <aside
          className={cn(
            "hidden lg:flex flex-col shrink-0 glass-surface rounded-[20px] p-3.5 sticky top-5 h-[calc(100vh-2.5rem)] transition-all duration-200 motion-reduce:transition-none",
            collapsed ? "w-[74px]" : "w-[264px]"
          )}
        >
          {renderSidebarContent(collapsed)}
        </aside>

        {/* Right Workspace Column */}
        <div className="flex-1 min-w-0 flex flex-col gap-4">
          {/* Floating Glass Topbar */}
          <header className="glass-surface rounded-[18px] px-3.5 sm:px-5 py-2.5 sticky top-3 lg:top-5 z-30 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              {/* Mobile menu button */}
              <Button
                variant="ghost"
                size="icon"
                aria-label="Open navigation menu"
                onClick={() => setMobileOpen(true)}
                className="lg:hidden size-9 rounded-xl hover:bg-white/60 dark:hover:bg-white/10"
              >
                <Menu className="size-4" />
              </Button>

              {/* Desktop collapse toggle */}
              <Button
                variant="ghost"
                size="icon"
                aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
                onClick={() => setCollapsed((c) => !c)}
                className="hidden lg:inline-flex size-9 rounded-xl hover:bg-white/60 dark:hover:bg-white/10 text-[#64748B] dark:text-[#94A3B8]"
              >
                {collapsed ? <PanelLeftOpen className="size-4" /> : <PanelLeftClose className="size-4" />}
              </Button>

              {/* Breadcrumbs */}
              <nav aria-label="Breadcrumb" className="hidden sm:flex items-center gap-1.5 text-xs min-w-0">
                <span className="text-[#64748B] dark:text-[#94A3B8] font-medium">Admin</span>
                <ChevronRight className="size-3.5 text-[#64748B]/70 dark:text-[#94A3B8]/70 shrink-0" />
                <span className="text-[#64748B] dark:text-[#94A3B8] truncate">{activeMeta.group}</span>
                <ChevronRight className="size-3.5 text-[#64748B]/70 dark:text-[#94A3B8]/70 shrink-0" />
                <span className="font-semibold text-[#111827] dark:text-[#F8FAFC] truncate">
                  {activeMeta.item.label}
                </span>
              </nav>
            </div>

            {/* Right Controls */}
            <div className="flex items-center gap-2 sm:gap-2.5">
              {/* Global Search */}
              <div className="relative hidden md:block w-56 lg:w-64">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-3.5 text-[#64748B] dark:text-[#94A3B8]" />
                <Input
                  value={globalSearch}
                  onChange={(e) => onGlobalSearchChange(e.target.value)}
                  placeholder="Filter current view..."
                  aria-label="Global admin filter"
                  className="h-9 pl-8 rounded-xl bg-white/60 dark:bg-[#0B1220]/50 border-white/70 dark:border-white/10 text-xs"
                />
              </div>

              {/* Refresh */}
              <Button
                variant="ghost"
                size="icon"
                aria-label="Refresh admin data"
                title="Refresh data"
                onClick={onRefresh}
                className="size-9 rounded-xl hover:bg-white/60 dark:hover:bg-white/10 text-[#64748B] dark:text-[#94A3B8]"
              >
                <RefreshCw className={cn("size-4", refreshing && "animate-spin")} />
              </Button>

              {/* Notifications Dropdown */}
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label="Admin notifications"
                    className="relative size-9 rounded-xl hover:bg-white/60 dark:hover:bg-white/10 text-[#64748B] dark:text-[#94A3B8]"
                  >
                    <Bell className="size-4" />
                    {(counts.failedJobs > 0 || counts.openTickets > 0) && (
                      <span className="absolute top-1.5 right-1.5 size-2 rounded-full bg-[#2563EB] ring-2 ring-white dark:ring-[#0B1220]" />
                    )}
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-72">
                  <DropdownMenuLabel>System Alerts</DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  <DropdownMenuGroup>
                    <DropdownMenuItem onClick={() => onSelectModule("failed-jobs")}>
                      <AlertTriangle className="size-4 text-amber-500" />
                      <span className="flex-1">Failed processing jobs</span>
                      <Badge variant="secondary" className="tabular-nums text-[10px]">
                        {counts.failedJobs}
                      </Badge>
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => onSelectModule("support-messages")}>
                      <MessageSquare className="size-4 text-[#2563EB]" />
                      <span className="flex-1">Open contact tickets</span>
                      <Badge variant="secondary" className="tabular-nums text-[10px]">
                        {counts.openTickets}
                      </Badge>
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => onSelectModule("system-health")}>
                      <Database className="size-4 text-emerald-500" />
                      <span className="flex-1">System health check</span>
                      <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-semibold">Live</span>
                    </DropdownMenuItem>
                  </DropdownMenuGroup>
                </DropdownMenuContent>
              </DropdownMenu>

              {/* Theme Switcher */}
              <ThemeToggle className="rounded-xl bg-white/60 dark:bg-[#0B1220]/50 border-white/70 dark:border-white/10" />

              {/* Admin Profile Menu */}
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button
                    type="button"
                    className="flex items-center gap-2 rounded-xl px-2 py-1.5 hover:bg-white/60 dark:hover:bg-white/10 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
                  >
                    <div className="size-7 rounded-lg bg-[#2563EB]/15 text-[#2563EB] dark:text-blue-300 flex items-center justify-center font-semibold text-xs">
                      {(adminUser?.name || adminUser?.email || "A").slice(0, 1).toUpperCase()}
                    </div>
                    <div className="hidden sm:flex flex-col items-start text-left">
                      <span className="text-xs font-semibold text-[#111827] dark:text-[#F8FAFC] leading-none">
                        {adminUser?.name || "Administrator"}
                      </span>
                      <span className="text-[10px] text-[#64748B] dark:text-[#94A3B8] mt-0.5 max-w-[130px] truncate">
                        {adminUser?.email}
                      </span>
                    </div>
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-56">
                  <DropdownMenuLabel className="flex flex-col gap-0.5">
                    <span className="text-xs font-semibold text-[#111827] dark:text-[#F8FAFC]">
                      {adminUser?.name || "Administrator"}
                    </span>
                    <span className="text-[10px] font-normal text-[#64748B] dark:text-[#94A3B8] truncate">
                      {adminUser?.email}
                    </span>
                  </DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  <DropdownMenuGroup>
                    <DropdownMenuItem onClick={() => onSelectModule("security")}>
                      <Shield className="size-3.5 text-[#2563EB]" />
                      <span>2FA Security</span>
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => onSelectModule("logs")}>
                      <Clock className="size-3.5 text-[#64748B]" />
                      <span>Audit Logs</span>
                    </DropdownMenuItem>
                  </DropdownMenuGroup>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    onClick={onLogout}
                    className="text-red-600 dark:text-red-400 focus:text-red-600 dark:focus:text-red-400 focus:bg-red-500/10"
                  >
                    <LogOut className="size-3.5" />
                    <span>Sign out</span>
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </header>

          {/* Main Workspace */}
          <main className="flex-1 flex flex-col gap-5 pb-6">{children}</main>
        </div>
      </div>
    </div>
  );
}
