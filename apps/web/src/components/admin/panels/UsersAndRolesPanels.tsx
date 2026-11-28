"use client";

import React, { useMemo, useState } from "react";
import { ColumnDef } from "@tanstack/react-table";
import { CheckCircle2, Shield, ShieldAlert, UserCheck, Users } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { GlassDataTable } from "@/components/admin/panels/GlassDataTable";
import type { AdminUserProfile } from "@/components/admin/admin-types";

interface UsersPanelProps {
  users: AdminUserProfile[];
  currentAdminId?: string;
  externalFilter?: string;
  onUpdateUser: (userId: string, payload: { role?: string; status?: string }) => Promise<void>;
}

export function UsersPanel({
  users,
  currentAdminId,
  externalFilter = "",
  onUpdateUser,
}: UsersPanelProps) {
  const [busyId, setBusyId] = useState<string | null>(null);

  const handleAction = async (userId: string, payload: { role?: string; status?: string }) => {
    setBusyId(userId);
    try {
      await onUpdateUser(userId, payload);
    } finally {
      setBusyId(null);
    }
  };

  const columns = useMemo<ColumnDef<AdminUserProfile>[]>(
    () => [
      {
        accessorKey: "email",
        header: "User",
        cell: ({ row }) => {
          const u = row.original;
          return (
            <div className="flex flex-col">
              <span className="font-semibold text-[#111827] dark:text-[#F8FAFC]">{u.email}</span>
              <span className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                {u.name || "Unnamed account"}
              </span>
            </div>
          );
        },
      },
      {
        accessorKey: "role",
        header: "Role",
        cell: ({ row }) => {
          const isAdmin = row.original.role === "admin";
          return (
            <Badge
              variant="secondary"
              className={
                isAdmin
                  ? "bg-[#2563EB]/15 text-[#2563EB] dark:text-blue-300 border-0 capitalize text-[10px]"
                  : "bg-slate-200/70 dark:bg-white/10 text-[#64748B] dark:text-[#94A3B8] border-0 capitalize text-[10px]"
              }
            >
              {row.original.role}
            </Badge>
          );
        },
      },
      {
        accessorKey: "status",
        header: "Status",
        cell: ({ row }) => {
          const active = row.original.status === "active";
          return (
            <Badge
              variant="secondary"
              className={
                active
                  ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-0 capitalize text-[10px]"
                  : "bg-red-500/15 text-red-600 dark:text-red-400 border-0 capitalize text-[10px]"
              }
            >
              {row.original.status}
            </Badge>
          );
        },
      },
      {
        accessorKey: "created_at",
        header: "Joined",
        cell: ({ row }) => (
          <span className="text-[11px] text-[#64748B] dark:text-[#94A3B8] tabular-nums">
            {new Date(row.original.created_at).toLocaleDateString()}
          </span>
        ),
      },
      {
        id: "actions",
        header: "Actions",
        enableSorting: false,
        cell: ({ row }) => {
          const u = row.original;
          const isSelf = currentAdminId === u.id;
          const isBusy = busyId === u.id;
          return (
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={isSelf || isBusy}
                onClick={() =>
                  handleAction(u.id, { status: u.status === "active" ? "suspended" : "active" })
                }
                className="h-7 rounded-lg text-[11px] px-2.5 bg-white/70 dark:bg-white/5"
              >
                {u.status === "active" ? "Suspend" : "Activate"}
              </Button>
              <Button
                variant="ghost"
                size="sm"
                disabled={isSelf || isBusy}
                onClick={() =>
                  handleAction(u.id, { role: u.role === "admin" ? "user" : "admin" })
                }
                className="h-7 rounded-lg text-[11px] px-2.5 text-[#2563EB] dark:text-[#3B82F6]"
              >
                {u.role === "admin" ? "Demote" : "Make Admin"}
              </Button>
            </div>
          );
        },
      },
    ],
    [busyId, currentAdminId]
  );

  return (
    <div className="glass-surface rounded-[20px] p-5 flex flex-col gap-4">
      <div>
        <h2 className="text-base font-semibold text-[#111827] dark:text-[#F8FAFC]">
          User Management
        </h2>
        <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
          Manage registered accounts, suspend abusive users, or assign administrator roles (audited).
        </p>
      </div>
      <GlassDataTable
        columns={columns}
        data={users}
        searchPlaceholder="Search users by email or name..."
        emptyMessage="No registered users found."
        externalFilter={externalFilter}
      />
    </div>
  );
}

export function RolesPermissionsPanel({ users }: { users: AdminUserProfile[] }) {
  const adminCount = users.filter((u) => u.role === "admin").length;
  const userCount = users.filter((u) => u.role !== "admin").length;

  const roles = [
    {
      name: "Administrator (`admin`)",
      count: adminCount,
      icon: Shield,
      description:
        "Full access to `/admin` console, tool limits, job cancellation, user suspension, billing inspection, support management, legal editing, and audit logs.",
      permissions: [
        "Enforced server-side via `require_admin` dependency",
        "Mandatory TOTP 2FA support",
        "All mutations recorded in `admin_audit_logs`",
      ],
    },
    {
      name: "Standard User (`user`)",
      count: userCount,
      icon: Users,
      description:
        "Access to public PDF tools, personal account dashboard (`/account`), subscription billing, and own server job history.",
      permissions: [
        "Single-owner job isolation (`user_id` check)",
        "Blocked from `/api/v1/admin/*` with HTTP 403",
        "Cannot view other users' files or audit logs",
      ],
    },
  ];

  return (
    <div className="flex flex-col gap-5">
      <div className="glass-surface rounded-[20px] p-5 flex flex-col gap-2">
        <div className="flex items-center gap-2">
          <UserCheck className="size-4 text-[#2563EB] dark:text-[#3B82F6]" />
          <h2 className="text-base font-semibold text-[#111827] dark:text-[#F8FAFC]">
            Roles &amp; Permissions (RBAC)
          </h2>
        </div>
        <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
          PDFFlow enforces role-based access control at the FastAPI dependency layer (`require_admin`). Roles are stored on the `users` table in PostgreSQL.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {roles.map((r) => {
          const Icon = r.icon;
          return (
            <div key={r.name} className="glass-surface rounded-[20px] p-5 flex flex-col gap-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="size-9 rounded-xl bg-[#2563EB]/12 text-[#2563EB] dark:text-[#3B82F6] flex items-center justify-center">
                    <Icon className="size-4" />
                  </div>
                  <h3 className="text-sm font-semibold text-[#111827] dark:text-[#F8FAFC]">
                    {r.name}
                  </h3>
                </div>
                <Badge variant="secondary" className="tabular-nums text-xs">
                  {r.count} accounts
                </Badge>
              </div>
              <p className="text-xs text-[#64748B] dark:text-[#94A3B8] leading-relaxed">
                {r.description}
              </p>
              <ul className="flex flex-col gap-2">
                {r.permissions.map((p) => (
                  <li key={p} className="flex items-center gap-2 text-xs text-[#111827] dark:text-[#F8FAFC]">
                    <CheckCircle2 className="size-3.5 text-emerald-500 shrink-0" />
                    <span>{p}</span>
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </div>

      <div className="glass-surface rounded-[18px] p-4 flex items-center gap-3 text-xs text-[#64748B] dark:text-[#94A3B8]">
        <ShieldAlert className="size-4 text-amber-500 shrink-0" />
        <span>
          Custom role creation is not enabled in this release. Assign or revoke `admin` privileges from the User Management module.
        </span>
      </div>
    </div>
  );
}
