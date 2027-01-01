"use client";

import Link from "next/link";
import {
  CreditCard,
  FileText,
  Gauge,
  LayoutDashboard,
  LogOut,
  Settings,
  User,
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useAuth } from "@/components/auth/AuthContext";

function getInitials(name?: string | null, email?: string) {
  const source = (name || email || "U").trim();
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}

export function UserMenu() {
  const { user, logout } = useAuth();
  if (!user) return null;

  const initials = getInitials(user.name, user.email);
  const displayName = user.name || user.email.split("@")[0];

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label="Open account menu"
          className="inline-flex items-center gap-2 rounded-full p-0.5 pr-2.5 border border-slate-200 dark:border-slate-700 bg-white/80 dark:bg-slate-900/80 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {user.avatar_url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={user.avatar_url}
              alt={displayName}
              className="size-7 rounded-full object-cover"
              referrerPolicy="no-referrer"
            />
          ) : (
            <span className="flex size-7 items-center justify-center rounded-full bg-primary text-[11px] font-semibold text-primary-foreground">
              {initials}
            </span>
          )}
          <span className="hidden lg:inline-block max-w-[120px] truncate text-xs font-medium text-slate-900 dark:text-slate-100">
            {displayName}
          </span>
        </button>
      </DropdownMenuTrigger>

      <DropdownMenuContent
        align="end"
        sideOffset={8}
        className="w-60 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white/95 dark:bg-slate-950/95 backdrop-blur-xl shadow-xl p-1.5"
      >
        <DropdownMenuLabel className="px-2.5 py-2 font-normal">
          <div className="flex flex-col gap-0.5">
            <span className="text-xs font-semibold text-slate-900 dark:text-white truncate">
              {displayName}
            </span>
            <span className="text-[11px] text-muted-foreground truncate">
              {user.email}
            </span>
          </div>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />

        <DropdownMenuItem asChild className="rounded-lg text-xs cursor-pointer gap-2 py-2">
          <Link href="/account">
            <User className="size-3.5 text-muted-foreground" />
            <span>My Account</span>
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild className="rounded-lg text-xs cursor-pointer gap-2 py-2">
          <Link href="/account?tab=overview">
            <LayoutDashboard className="size-3.5 text-muted-foreground" />
            <span>Dashboard</span>
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild className="rounded-lg text-xs cursor-pointer gap-2 py-2">
          <Link href="/account?tab=files">
            <FileText className="size-3.5 text-muted-foreground" />
            <span>My Files</span>
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild className="rounded-lg text-xs cursor-pointer gap-2 py-2">
          <Link href="/account?tab=usage">
            <Gauge className="size-3.5 text-muted-foreground" />
            <span>Usage &amp; Limits</span>
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild className="rounded-lg text-xs cursor-pointer gap-2 py-2">
          <Link href="/account?tab=billing">
            <CreditCard className="size-3.5 text-muted-foreground" />
            <span>Subscription &amp; Billing</span>
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild className="rounded-lg text-xs cursor-pointer gap-2 py-2">
          <Link href="/account?tab=settings">
            <Settings className="size-3.5 text-muted-foreground" />
            <span>Account Settings</span>
          </Link>
        </DropdownMenuItem>

        <DropdownMenuSeparator />
        <DropdownMenuItem
          onClick={() => logout()}
          className="rounded-lg text-xs cursor-pointer gap-2 py-2 text-rose-600 dark:text-rose-400 focus:text-rose-600 dark:focus:text-rose-400"
        >
          <LogOut className="size-3.5" />
          <span>Sign Out</span>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
