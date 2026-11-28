"use client";

import React, { useMemo, useState } from "react";
import { ColumnDef } from "@tanstack/react-table";
import { SlidersHorizontal } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { GlassDataTable } from "@/components/admin/panels/GlassDataTable";
import type { JobItem, ToolItem } from "@/components/admin/admin-types";

interface ToolsPanelProps {
  tools: ToolItem[];
  externalFilter?: string;
  onUpdateTool: (
    toolId: string,
    payload: { enabled?: boolean; max_file_mb?: number; timeout_seconds?: number }
  ) => Promise<void>;
}

export function ToolsPanel({ tools, externalFilter = "", onUpdateTool }: ToolsPanelProps) {
  const [editingTool, setEditingTool] = useState<ToolItem | null>(null);
  const [maxFileMb, setMaxFileMb] = useState("");
  const [timeoutSec, setTimeoutSec] = useState("");
  const [saving, setSaving] = useState(false);

  const openEdit = (tool: ToolItem) => {
    setEditingTool(tool);
    setMaxFileMb(String(tool.max_file_mb));
    setTimeoutSec(String(tool.timeout_seconds));
  };

  const handleSaveLimits = async () => {
    if (!editingTool) return;
    setSaving(true);
    try {
      await onUpdateTool(editingTool.id, {
        max_file_mb: Number(maxFileMb) || editingTool.max_file_mb,
        timeout_seconds: Number(timeoutSec) || editingTool.timeout_seconds,
      });
      setEditingTool(null);
    } finally {
      setSaving(false);
    }
  };

  const columns = useMemo<ColumnDef<ToolItem>[]>(
    () => [
      {
        accessorKey: "name",
        header: "Tool",
        cell: ({ row }) => (
          <div className="flex flex-col">
            <span className="font-semibold text-[#111827] dark:text-[#F8FAFC]">
              {row.original.name}
            </span>
            <span className="text-[11px] font-mono text-[#64748B] dark:text-[#94A3B8]">
              /{row.original.slug}
            </span>
          </div>
        ),
      },
      {
        accessorKey: "category",
        header: "Category",
        cell: ({ row }) => (
          <Badge variant="secondary" className="text-[10px] capitalize">
            {row.original.category}
          </Badge>
        ),
      },
      {
        accessorKey: "processing_mode",
        header: "Engine",
        cell: ({ row }) => (
          <Badge
            variant="secondary"
            className={
              row.original.processing_mode === "browser"
                ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-0 text-[10px] capitalize"
                : "bg-blue-500/15 text-[#2563EB] dark:text-blue-300 border-0 text-[10px] capitalize"
            }
          >
            {row.original.processing_mode}
          </Badge>
        ),
      },
      {
        accessorKey: "max_file_mb",
        header: "Limits",
        cell: ({ row }) => (
          <span className="text-xs tabular-nums text-[#64748B] dark:text-[#94A3B8]">
            {row.original.max_file_mb} MB • {row.original.timeout_seconds}s
          </span>
        ),
      },
      {
        accessorKey: "enabled",
        header: "Status",
        cell: ({ row }) => (
          <div className="flex items-center gap-2">
            <Switch
              checked={row.original.enabled}
              aria-label={`Toggle ${row.original.name}`}
              onCheckedChange={(checked) => onUpdateTool(row.original.id, { enabled: checked })}
            />
            <span className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
              {row.original.enabled ? "Enabled" : "Disabled"}
            </span>
          </div>
        ),
      },
      {
        id: "actions",
        header: "Configure",
        enableSorting: false,
        cell: ({ row }) => (
          <Button
            variant="outline"
            size="sm"
            onClick={() => openEdit(row.original)}
            className="h-7 rounded-lg text-[11px] px-2.5 bg-white/70 dark:bg-white/5"
          >
            <SlidersHorizontal className="size-3 mr-1.5" />
            Limits
          </Button>
        ),
      },
    ],
    [onUpdateTool]
  );

  return (
    <div className="glass-surface rounded-[20px] p-5 flex flex-col gap-4">
      <div>
        <h2 className="text-base font-semibold text-[#111827] dark:text-[#F8FAFC]">
          PDF Tools Management
        </h2>
        <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
          Enable or disable tools and configure maximum file size &amp; execution timeouts.
        </p>
      </div>

      <GlassDataTable
        columns={columns}
        data={tools}
        searchPlaceholder="Search tools by name, slug, or category..."
        externalFilter={externalFilter}
        pageSize={12}
      />

      <Dialog open={!!editingTool} onOpenChange={(open) => !open && setEditingTool(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Configure {editingTool?.name}</DialogTitle>
            <DialogDescription>
              Adjust operational limits stored in PostgreSQL. Changes are recorded in the audit log.
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-4 py-2">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="tool-max-mb" className="text-xs">
                Max File Size (MB)
              </Label>
              <Input
                id="tool-max-mb"
                type="number"
                min={1}
                max={500}
                value={maxFileMb}
                onChange={(e) => setMaxFileMb(e.target.value)}
                className="h-9 rounded-xl"
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="tool-timeout" className="text-xs">
                Execution Timeout (Seconds)
              </Label>
              <Input
                id="tool-timeout"
                type="number"
                min={10}
                max={600}
                value={timeoutSec}
                onChange={(e) => setTimeoutSec(e.target.value)}
                className="h-9 rounded-xl"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditingTool(null)} className="rounded-xl">
              Cancel
            </Button>
            <Button
              disabled={saving}
              onClick={handleSaveLimits}
              className="rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white"
            >
              {saving ? "Saving..." : "Save changes"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

interface JobsPanelProps {
  jobs: JobItem[];
  onlyFailed?: boolean;
  externalFilter?: string;
  onCancelJob: (jobId: string) => Promise<void>;
}

export function JobsPanel({
  jobs,
  onlyFailed = false,
  externalFilter = "",
  onCancelJob,
}: JobsPanelProps) {
  const filteredJobs = useMemo(
    () => (onlyFailed ? jobs.filter((j) => j.status === "failed") : jobs),
    [jobs, onlyFailed]
  );

  const columns = useMemo<ColumnDef<JobItem>[]>(
    () => [
      {
        accessorKey: "tool_slug",
        header: "Tool",
        cell: ({ row }) => (
          <div className="flex flex-col">
            <span className="font-semibold text-[#111827] dark:text-[#F8FAFC]">
              {row.original.tool_slug}
            </span>
            <span className="text-[10px] font-mono text-[#64748B] dark:text-[#94A3B8]">
              {row.original.id.slice(0, 8)}…
            </span>
          </div>
        ),
      },
      {
        accessorKey: "status",
        header: "Status",
        cell: ({ row }) => {
          const s = row.original.status;
          return (
            <Badge
              variant="secondary"
              className={
                s === "completed"
                  ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-0 text-[10px] capitalize"
                  : s === "failed" || s === "cancelled"
                  ? "bg-red-500/15 text-red-600 dark:text-red-400 border-0 text-[10px] capitalize"
                  : "bg-blue-500/15 text-[#2563EB] dark:text-blue-300 border-0 text-[10px] capitalize"
              }
            >
              {s}
            </Badge>
          );
        },
      },
      {
        accessorKey: "input_bytes",
        header: "Size",
        cell: ({ row }) => (
          <span className="tabular-nums text-xs text-[#64748B] dark:text-[#94A3B8]">
            {(row.original.input_bytes / 1024).toFixed(1)} KB
          </span>
        ),
      },
      {
        accessorKey: "progress",
        header: "Progress",
        cell: ({ row }) => (
          <span className="tabular-nums text-xs">{row.original.progress}%</span>
        ),
      },
      {
        accessorKey: "created_at",
        header: "Created",
        cell: ({ row }) => (
          <span className="tabular-nums text-[11px] text-[#64748B] dark:text-[#94A3B8]">
            {new Date(row.original.created_at).toLocaleString()}
          </span>
        ),
      },
      {
        id: "actions",
        header: "Action",
        enableSorting: false,
        cell: ({ row }) => {
          const j = row.original;
          if (j.status === "cancelled" || j.status === "completed") {
            return <span className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">—</span>;
          }
          return (
            <Button
              variant="destructive"
              size="sm"
              onClick={() => onCancelJob(j.id)}
              className="h-7 rounded-lg text-[11px] px-2.5"
            >
              Cancel &amp; Purge
            </Button>
          );
        },
      },
    ],
    [onCancelJob]
  );

  return (
    <div className="glass-surface rounded-[20px] p-5 flex flex-col gap-4">
      <div>
        <h2 className="text-base font-semibold text-[#111827] dark:text-[#F8FAFC]">
          {onlyFailed ? "Failed Jobs" : "Processing Jobs"}
        </h2>
        <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
          {onlyFailed
            ? "Inspect failed server PDF jobs and purge any remaining temporary files."
            : "Monitor recent server PDF processing jobs across guest and registered users."}
        </p>
      </div>

      <GlassDataTable
        columns={columns}
        data={filteredJobs}
        searchPlaceholder="Filter jobs by tool or status..."
        emptyMessage={onlyFailed ? "No failed jobs recorded." : "No processing jobs found."}
        externalFilter={externalFilter}
      />
    </div>
  );
}
