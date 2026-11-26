"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Search, Loader2, ChevronLeft, ChevronRight, Activity } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

interface LogEntry {
  id: string;
  template_identifier?: string | null;
  recipient_email: string;
  subject: string;
  status: string;
  error_message?: string | null;
  created_at: string;
}

export function NotificationLogsPanel() {
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const pageSize = 20;

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("All");
  const [loading, setLoading] = useState(true);

  const loadLogs = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        page: String(page),
        page_size: String(pageSize),
      });
      if (search.trim()) params.set("search", search.trim());
      if (statusFilter !== "All") params.set("status", statusFilter);

      const res = await fetch(`/api/v1/admin/support/notification-logs?${params.toString()}`, {
        credentials: "include",
      });
      if (res.ok) {
        const data = await res.json();
        setLogs(data.items || []);
        setTotal(data.total || 0);
      }
    } finally {
      setLoading(false);
    }
  }, [page, search, statusFilter]);

  useEffect(() => {
    loadLogs();
  }, [loadLogs]);

  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  return (
    <Card>
      <CardHeader className="pb-3 border-b">
        <CardTitle className="text-base font-semibold flex items-center gap-2">
          <Activity className="size-4 text-primary" />
          Notification &amp; Delivery Logs
        </CardTitle>
        <CardDescription className="text-xs">
          Audit trail of every outbound email attempt, status, and delivery error
        </CardDescription>
      </CardHeader>

      <CardContent className="pt-4 space-y-4">
        <div className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <Search className="size-3.5 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
            <Input
              placeholder="Search recipient, subject, template..."
              value={search}
              onChange={(e) => {
                setPage(1);
                setSearch(e.target.value);
              }}
              className="h-9 pl-8 text-xs"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => {
              setPage(1);
              setStatusFilter(e.target.value);
            }}
            className="h-9 rounded-md border border-input bg-background px-3 text-xs"
          >
            <option value="All">All Statuses</option>
            <option value="sent">sent</option>
            <option value="failed">failed</option>
            <option value="skipped_unconfigured">skipped_unconfigured</option>
            <option value="skipped_inactive">skipped_inactive</option>
          </select>
        </div>

        {loading ? (
          <div className="py-10 flex justify-center">
            <Loader2 className="size-6 animate-spin text-primary" />
          </div>
        ) : logs.length === 0 ? (
          <div className="py-10 text-center text-xs text-muted-foreground">
            No notification logs found.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="border-b text-muted-foreground">
                <tr>
                  <th className="py-2 pr-3 font-medium">Recipient</th>
                  <th className="py-2 pr-3 font-medium">Template</th>
                  <th className="py-2 pr-3 font-medium">Subject</th>
                  <th className="py-2 pr-3 font-medium">Status</th>
                  <th className="py-2 pr-3 font-medium">Details</th>
                  <th className="py-2 text-right font-medium">Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {logs.map((l) => (
                  <tr key={l.id} className="hover:bg-muted/30">
                    <td className="py-2 pr-3 font-medium">{l.recipient_email}</td>
                    <td className="py-2 pr-3 font-mono text-[11px]">
                      {l.template_identifier || "-"}
                    </td>
                    <td className="py-2 pr-3 max-w-[200px] truncate">{l.subject}</td>
                    <td className="py-2 pr-3">
                      <Badge
                        variant={l.status === "sent" ? "default" : l.status === "failed" ? "destructive" : "secondary"}
                        className="text-[10px]"
                      >
                        {l.status}
                      </Badge>
                    </td>
                    <td className="py-2 pr-3 max-w-[220px] truncate text-muted-foreground">
                      {l.error_message || "Delivered"}
                    </td>
                    <td className="py-2 text-right whitespace-nowrap text-muted-foreground">
                      {new Date(l.created_at).toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {total > pageSize && (
          <div className="flex items-center justify-between pt-2 text-xs text-muted-foreground">
            <span>
              Page {page} of {totalPages} ({total} total)
            </span>
            <div className="flex items-center gap-1.5">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-7 px-2"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                <ChevronLeft className="size-3.5" />
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-7 px-2"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              >
                <ChevronRight className="size-3.5" />
              </Button>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
