"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Search,
  Download,
  Eye,
  Trash2,
  ArrowLeft,
  Send,
  Paperclip,
  Loader2,
  AlertCircle,
  CheckCircle2,
  Mail,
  Save,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription } from "@/components/ui/alert";

interface ContactStats {
  total: number;
  new: number;
  open: number;
  in_progress: number;
  waiting_for_user: number;
  resolved: number;
  closed: number;
}

interface MessageSummary {
  id: string;
  ticket_number: string;
  full_name: string;
  email: string;
  subject: string;
  inquiry_type: string;
  related_tool?: string | null;
  status: string;
  priority: string;
  has_attachment: boolean;
  created_at: string;
}

interface ReplyItem {
  id: string;
  sender_type: string;
  sender_name: string;
  body: string;
  email_sent: boolean;
  created_at: string;
}

interface LogItem {
  id: string;
  template_identifier?: string | null;
  recipient_email: string;
  status: string;
  error_message?: string | null;
  created_at: string;
}

interface MessageDetail extends MessageSummary {
  message: string;
  attachment_original_name?: string | null;
  attachment_size_bytes?: number | null;
  admin_notes?: string | null;
  replies: ReplyItem[];
  notification_logs: LogItem[];
}

const STATUSES = ["New", "Open", "In Progress", "Waiting for User", "Resolved", "Closed"] as const;
const PRIORITIES = ["Low", "Normal", "High", "Urgent"] as const;
const INQUIRY_TYPES = [
  "General Inquiry",
  "Technical Support",
  "Bug Report",
  "Feature Request",
  "Billing & Pricing",
  "Business Inquiry",
  "Other",
] as const;

export function ContactMessagesPanel() {
  const [stats, setStats] = useState<ContactStats | null>(null);
  const [messages, setMessages] = useState<MessageSummary[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const pageSize = 15;

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("All");
  const [inquiryFilter, setInquiryFilter] = useState("All");
  const [priorityFilter, setPriorityFilter] = useState("All");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");

  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<MessageDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  // Detail edit & reply state
  const [editStatus, setEditStatus] = useState("");
  const [editPriority, setEditPriority] = useState("");
  const [editNotes, setEditNotes] = useState("");
  const [replyBody, setReplyBody] = useState("");
  const [replyNextStatus, setReplyNextStatus] = useState("");
  const [actionBusy, setActionBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const fetchListAndStats = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        page: String(page),
        page_size: String(pageSize),
      });
      if (search.trim()) params.set("search", search.trim());
      if (statusFilter !== "All") params.set("status", statusFilter);
      if (inquiryFilter !== "All") params.set("inquiry_type", inquiryFilter);
      if (priorityFilter !== "All") params.set("priority", priorityFilter);
      if (dateFrom) params.set("date_from", dateFrom);
      if (dateTo) params.set("date_to", dateTo);

      const [statsRes, listRes] = await Promise.all([
        fetch("/api/v1/admin/support/messages/stats", { credentials: "include" }),
        fetch(`/api/v1/admin/support/messages?${params.toString()}`, { credentials: "include" }),
      ]);
      if (statsRes.ok) setStats(await statsRes.json());
      if (listRes.ok) {
        const data = await listRes.json();
        setMessages(data.items || []);
        setTotal(data.total || 0);
      }
    } finally {
      setLoading(false);
    }
  }, [page, search, statusFilter, inquiryFilter, priorityFilter, dateFrom, dateTo]);

  useEffect(() => {
    fetchListAndStats();
  }, [fetchListAndStats]);

  const openDetail = async (id: string) => {
    setDetailLoading(true);
    setFeedback(null);
    try {
      const res = await fetch(`/api/v1/admin/support/messages/${id}`, { credentials: "include" });
      if (res.ok) {
        const data: MessageDetail = await res.json();
        setSelected(data);
        setEditStatus(data.status);
        setEditPriority(data.priority);
        setEditNotes(data.admin_notes || "");
        setReplyNextStatus("");
      }
    } finally {
      setDetailLoading(false);
    }
  };

  const handleSaveMeta = async () => {
    if (!selected) return;
    setActionBusy(true);
    setFeedback(null);
    try {
      const res = await fetch(`/api/v1/admin/support/messages/${selected.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          status: editStatus,
          priority: editPriority,
          admin_notes: editNotes,
        }),
      });
      if (!res.ok) throw new Error("Failed to update message.");
      const updated: MessageDetail = await res.json();
      setSelected(updated);
      setFeedback({ type: "success", text: "Ticket updated successfully." });
      fetchListAndStats();
    } catch (err: unknown) {
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "Update failed.",
      });
    } finally {
      setActionBusy(false);
    }
  };

  const handleSendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected || replyBody.trim().length < 2) return;
    setActionBusy(true);
    setFeedback(null);
    try {
      const res = await fetch(`/api/v1/admin/support/messages/${selected.id}/reply`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          body: replyBody.trim(),
          update_status: replyNextStatus || undefined,
        }),
      });
      if (!res.ok) throw new Error("Failed to send reply.");
      const replyData: ReplyItem = await res.json();
      setReplyBody("");
      setFeedback({
        type: "success",
        text: replyData.email_sent
          ? "Reply saved and email sent to customer."
          : "Reply saved to conversation history (SMTP not configured or delivery skipped—check Notification Logs).",
      });
      await openDetail(selected.id);
      fetchListAndStats();
    } catch (err: unknown) {
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "Reply failed.",
      });
    } finally {
      setActionBusy(false);
    }
  };

  const handleDelete = async (id: string, ticket: string) => {
    if (!window.confirm(`Delete ticket ${ticket} permanently? This cannot be undone.`)) return;
    const res = await fetch(`/api/v1/admin/support/messages/${id}`, {
      method: "DELETE",
      credentials: "include",
    });
    if (res.ok) {
      if (selected?.id === id) setSelected(null);
      fetchListAndStats();
    }
  };

  const handleExportCsv = () => {
    const params = new URLSearchParams();
    if (search.trim()) params.set("search", search.trim());
    if (statusFilter !== "All") params.set("status", statusFilter);
    if (inquiryFilter !== "All") params.set("inquiry_type", inquiryFilter);
    if (priorityFilter !== "All") params.set("priority", priorityFilter);
    if (dateFrom) params.set("date_from", dateFrom);
    if (dateTo) params.set("date_to", dateTo);
    window.location.href = `/api/v1/admin/support/messages/export?${params.toString()}`;
  };

  // Detail View
  if (selected) {
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setSelected(null)}
            className="text-xs gap-1.5"
          >
            <ArrowLeft className="size-3.5" />
            <span>Back to messages</span>
          </Button>
          <div className="flex items-center gap-2">
            <Badge variant="outline" className="font-mono text-xs">
              {selected.ticket_number}
            </Badge>
            <Button
              type="button"
              variant="destructive"
              size="sm"
              className="text-xs h-8 gap-1.5"
              onClick={() => handleDelete(selected.id, selected.ticket_number)}
            >
              <Trash2 className="size-3.5" />
              <span>Delete</span>
            </Button>
          </div>
        </div>

        {feedback && (
          <Alert variant={feedback.type === "error" ? "destructive" : "default"}>
            {feedback.type === "error" ? (
              <AlertCircle className="size-4" />
            ) : (
              <CheckCircle2 className="size-4 text-emerald-600" />
            )}
            <AlertDescription className="text-xs">{feedback.text}</AlertDescription>
          </Alert>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left: Original Message + Conversation + Reply */}
          <div className="lg:col-span-8 space-y-6">
            <Card>
              <CardHeader className="pb-3 border-b">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <CardTitle className="text-base font-bold">{selected.subject}</CardTitle>
                    <CardDescription className="text-xs mt-1">
                      From <strong>{selected.full_name}</strong> ({selected.email}) ·{" "}
                      {new Date(selected.created_at).toLocaleString()}
                    </CardDescription>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Badge variant="secondary" className="text-[11px]">
                      {selected.inquiry_type}
                    </Badge>
                    {selected.related_tool && (
                      <Badge variant="outline" className="text-[11px]">
                        {selected.related_tool}
                      </Badge>
                    )}
                  </div>
                </div>
              </CardHeader>
              <CardContent className="pt-4 space-y-4">
                <div className="text-sm whitespace-pre-wrap leading-relaxed text-foreground">
                  {selected.message}
                </div>
                {selected.has_attachment && (
                  <div className="pt-2 border-t flex items-center justify-between">
                    <span className="text-xs text-muted-foreground flex items-center gap-1.5">
                      <Paperclip className="size-3.5" />
                      {selected.attachment_original_name || "Attachment"}
                    </span>
                    <Button variant="outline" size="sm" className="h-7 text-xs" asChild>
                      <a href={`/api/v1/admin/support/messages/${selected.id}/attachment`}>
                        Download Attachment
                      </a>
                    </Button>
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Conversation History */}
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-sm font-semibold">
                  Conversation History ({selected.replies.length})
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                {selected.replies.length === 0 ? (
                  <p className="text-xs text-muted-foreground">No replies sent yet.</p>
                ) : (
                  <div className="space-y-3">
                    {selected.replies.map((r) => (
                      <div
                        key={r.id}
                        className="p-3.5 rounded-xl border bg-muted/40 space-y-1.5"
                      >
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-semibold text-foreground">{r.sender_name}</span>
                          <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
                            <span className="inline-flex items-center gap-1">
                              <Mail className="size-3" />
                              {r.email_sent ? "Email sent" : "Saved (email not sent)"}
                            </span>
                            <span>{new Date(r.created_at).toLocaleString()}</span>
                          </div>
                        </div>
                        <p className="text-xs sm:text-sm whitespace-pre-wrap text-foreground">
                          {r.body}
                        </p>
                      </div>
                    ))}
                  </div>
                )}

                {/* Reply Form */}
                <form onSubmit={handleSendReply} className="pt-4 border-t space-y-3">
                  <Label htmlFor="replyBody" className="text-xs font-semibold">
                    Send Email Reply to {selected.email}
                  </Label>
                  <textarea
                    id="replyBody"
                    rows={4}
                    required
                    placeholder="Write your response to the customer..."
                    value={replyBody}
                    onChange={(e) => setReplyBody(e.target.value)}
                    className="flex w-full rounded-md border border-input bg-background px-3 py-2 text-xs sm:text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  />
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <select
                      value={replyNextStatus}
                      onChange={(e) => setReplyNextStatus(e.target.value)}
                      className="h-9 rounded-md border border-input bg-background px-2.5 text-xs"
                    >
                      <option value="">Keep status ({selected.status})</option>
                      <option value="In Progress">Set status: In Progress</option>
                      <option value="Waiting for User">Set status: Waiting for User</option>
                      <option value="Resolved">Set status: Resolved</option>
                    </select>
                    <Button
                      type="submit"
                      size="sm"
                      disabled={actionBusy || replyBody.trim().length < 2}
                      className="h-9 text-xs gap-1.5 bg-[#2563EB] hover:bg-blue-700 text-white"
                    >
                      {actionBusy ? <Loader2 className="size-3.5 animate-spin" /> : <Send className="size-3.5" />}
                      <span>Send Reply</span>
                    </Button>
                  </div>
                </form>
              </CardContent>
            </Card>
          </div>

          {/* Right: Ticket Controls & Private Admin Notes */}
          <div className="lg:col-span-4 space-y-6">
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-sm font-semibold">Ticket Properties</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-1.5">
                  <Label className="text-xs">Status</Label>
                  <select
                    value={editStatus}
                    onChange={(e) => setEditStatus(e.target.value)}
                    className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-xs"
                  >
                    {STATUSES.map((s) => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs">Priority</Label>
                  <select
                    value={editPriority}
                    onChange={(e) => setEditPriority(e.target.value)}
                    className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-xs"
                  >
                    {PRIORITIES.map((p) => (
                      <option key={p} value={p}>{p}</option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs">
                    Private Admin Notes <span className="text-muted-foreground">(Internal only)</span>
                  </Label>
                  <textarea
                    rows={4}
                    placeholder="Internal notes never shown to the customer..."
                    value={editNotes}
                    onChange={(e) => setEditNotes(e.target.value)}
                    className="flex w-full rounded-md border border-input bg-background px-3 py-2 text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  />
                </div>

                <Button
                  type="button"
                  size="sm"
                  disabled={actionBusy}
                  onClick={handleSaveMeta}
                  className="w-full h-9 text-xs gap-1.5"
                >
                  <Save className="size-3.5" />
                  <span>Save Changes</span>
                </Button>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Email Delivery Logs ({selected.notification_logs.length})
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-xs">
                {selected.notification_logs.length === 0 ? (
                  <p className="text-muted-foreground">No notification attempts recorded.</p>
                ) : (
                  selected.notification_logs.map((l) => (
                    <div key={l.id} className="p-2 rounded-lg border space-y-0.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-[11px] truncate">
                          {l.template_identifier || "email"}
                        </span>
                        <Badge
                          variant={l.status === "sent" ? "default" : "secondary"}
                          className="text-[10px]"
                        >
                          {l.status}
                        </Badge>
                      </div>
                      <p className="text-[11px] text-muted-foreground truncate">{l.recipient_email}</p>
                      {l.error_message && (
                        <p className="text-[10px] text-destructive">{l.error_message}</p>
                      )}
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      </div>
    );
  }

  // Dashboard + Table View
  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  return (
    <div className="space-y-6">
      {/* Stats Row */}
      {stats && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          {[
            { label: "Total", value: stats.total },
            { label: "New", value: stats.new },
            { label: "Open", value: stats.open },
            { label: "In Progress", value: stats.in_progress },
            { label: "Resolved", value: stats.resolved },
            { label: "Closed", value: stats.closed },
          ].map((stat) => (
            <Card key={stat.label}>
              <CardContent className="p-4">
                <p className="text-[11px] font-medium text-muted-foreground">{stat.label}</p>
                <p className="text-xl font-bold tabular-nums mt-1">{stat.value}</p>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Filters & Export */}
      <Card>
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <CardTitle className="text-base font-semibold">Contact Messages</CardTitle>
              <CardDescription className="text-xs">
                Manage customer inquiries, status, priority, and replies
              </CardDescription>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleExportCsv}
              className="h-8 text-xs gap-1.5"
            >
              <Download className="size-3.5" />
              <span>Export CSV</span>
            </Button>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
            <div className="relative lg:col-span-2">
              <Search className="size-3.5 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
              <Input
                placeholder="Search ticket, name, email..."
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
              className="h-9 rounded-md border border-input bg-background px-2.5 text-xs"
            >
              <option value="All">All Statuses</option>
              {STATUSES.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>

            <select
              value={inquiryFilter}
              onChange={(e) => {
                setPage(1);
                setInquiryFilter(e.target.value);
              }}
              className="h-9 rounded-md border border-input bg-background px-2.5 text-xs"
            >
              <option value="All">All Inquiry Types</option>
              {INQUIRY_TYPES.map((t) => (
                <option key={t} value={t}>{t}</option>
              ))}
            </select>

            <select
              value={priorityFilter}
              onChange={(e) => {
                setPage(1);
                setPriorityFilter(e.target.value);
              }}
              className="h-9 rounded-md border border-input bg-background px-2.5 text-xs"
            >
              <option value="All">All Priorities</option>
              {PRIORITIES.map((p) => (
                <option key={p} value={p}>{p}</option>
              ))}
            </select>

            <Input
              type="date"
              aria-label="Filter from date"
              value={dateFrom}
              onChange={(e) => {
                setPage(1);
                setDateFrom(e.target.value);
              }}
              className="h-9 text-xs"
            />
          </div>

          {loading || detailLoading ? (
            <div className="py-10 flex justify-center">
              <Loader2 className="size-6 animate-spin text-primary" />
            </div>
          ) : messages.length === 0 ? (
            <div className="py-10 text-center text-xs text-muted-foreground">
              No contact messages match your current filters.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="border-b text-muted-foreground">
                  <tr>
                    <th className="py-2.5 pr-3 font-medium">Ticket</th>
                    <th className="py-2.5 pr-3 font-medium">Customer</th>
                    <th className="py-2.5 pr-3 font-medium">Subject</th>
                    <th className="py-2.5 pr-3 font-medium">Type</th>
                    <th className="py-2.5 pr-3 font-medium">Priority</th>
                    <th className="py-2.5 pr-3 font-medium">Status</th>
                    <th className="py-2.5 pr-3 font-medium">Submitted</th>
                    <th className="py-2.5 text-right font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {messages.map((m) => (
                    <tr key={m.id} className="hover:bg-muted/30">
                      <td className="py-2.5 pr-3 font-mono whitespace-nowrap">{m.ticket_number}</td>
                      <td className="py-2.5 pr-3">
                        <div className="font-medium text-foreground">{m.full_name}</div>
                        <div className="text-[11px] text-muted-foreground">{m.email}</div>
                      </td>
                      <td className="py-2.5 pr-3 max-w-[200px] truncate">{m.subject}</td>
                      <td className="py-2.5 pr-3 whitespace-nowrap">{m.inquiry_type}</td>
                      <td className="py-2.5 pr-3">
                        <Badge variant="outline" className="text-[10px]">{m.priority}</Badge>
                      </td>
                      <td className="py-2.5 pr-3">
                        <Badge variant={m.status === "New" ? "default" : "secondary"} className="text-[10px]">
                          {m.status}
                        </Badge>
                      </td>
                      <td className="py-2.5 pr-3 whitespace-nowrap text-muted-foreground">
                        {new Date(m.created_at).toLocaleDateString()}
                      </td>
                      <td className="py-2.5 text-right whitespace-nowrap space-x-1">
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="h-7 px-2 text-xs"
                          onClick={() => openDetail(m.id)}
                        >
                          <Eye className="size-3.5 mr-1" />
                          View
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="h-7 px-2 text-xs text-destructive hover:text-destructive"
                          onClick={() => handleDelete(m.id, m.ticket_number)}
                        >
                          <Trash2 className="size-3.5" />
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* Pagination */}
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
    </div>
  );
}
