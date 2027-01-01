"use client";

import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Loader2, Mail, Play, RefreshCw, Send, ShieldAlert, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";

interface OverviewData {
  queued: number;
  sent: number;
  failed: number;
  skipped_unconfigured: number;
  skipped_suppressed: number;
  suppressions_count: number;
  provider: string;
}

interface QueueRow {
  id: string;
  recipient_email: string;
  template_identifier: string;
  category: string;
  subject: string;
  status: string;
  attempts: number;
  max_attempts: number;
  last_error: string | null;
}

interface AutomationRow {
  id: string;
  rule_key: string;
  name: string;
  category: string;
  is_enabled: boolean;
  is_mandatory: boolean;
  delay_minutes: number;
  cooldown_hours: number;
}

interface SuppressionRow {
  id: string;
  email: string;
  reason: string;
  source: string | null;
}

export function EmailAutomationPanel() {
  const [tab, setTab] = useState<"queue" | "automations" | "campaigns" | "suppressions">("queue");
  const [overview, setOverview] = useState<OverviewData | null>(null);
  const [queue, setQueue] = useState<QueueRow[]>([]);
  const [rules, setRules] = useState<AutomationRow[]>([]);
  const [suppressions, setSuppressions] = useState<SuppressionRow[]>([]);
  const [loading, setLoading] = useState(true);

  // Campaign send
  const [segment, setSegment] = useState("free_users");
  const [previewCount, setPreviewCount] = useState<number | null>(null);
  const [campSubject, setCampSubject] = useState("");
  const [campHeadline, setCampHeadline] = useState("");
  const [campBody, setCampBody] = useState("");
  const [sendingCamp, setSendingCamp] = useState(false);

  // Add suppression
  const [newSupEmail, setNewSupEmail] = useState("");

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [ov, qu, au, su] = await Promise.all([
        fetch("/api/v1/admin/email/overview", { credentials: "include" }),
        fetch("/api/v1/admin/email/queue", { credentials: "include" }),
        fetch("/api/v1/admin/email/automations", { credentials: "include" }),
        fetch("/api/v1/admin/email/suppressions", { credentials: "include" }),
      ]);
      if (ov.ok) setOverview(await ov.json());
      if (qu.ok) setQueue(await qu.json());
      if (au.ok) setRules(await au.json());
      if (su.ok) setSuppressions(await su.json());
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  useEffect(() => {
    fetch(`/api/v1/admin/email/segments/preview?segment=${encodeURIComponent(segment)}`, {
      credentials: "include",
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setPreviewCount(d?.recipient_count ?? null))
      .catch(() => {});
  }, [segment]);

  const handleProcessQueue = async () => {
    const res = await fetch("/api/v1/admin/email/queue/process", { method: "POST", credentials: "include" });
    if (res.ok) {
      const d = await res.json();
      toast.success(`Processed ${d.processed} queued email(s) (${d.sent} sent, ${d.skipped_unconfigured} unconfigured).`);
      loadAll();
    }
  };

  const handleRetry = async (id: string) => {
    const res = await fetch(`/api/v1/admin/email/queue/${id}/retry`, { method: "POST", credentials: "include" });
    if (res.ok) {
      toast.success("Retry attempted.");
      loadAll();
    }
  };

  const handleToggleRule = async (r: AutomationRow) => {
    if (r.is_mandatory) {
      toast.error("Mandatory security and billing emails cannot be disabled.");
      return;
    }
    const res = await fetch(`/api/v1/admin/email/automations/${r.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ is_enabled: !r.is_enabled }),
    });
    if (res.ok) {
      toast.success(`${r.name} updated.`);
      loadAll();
    }
  };

  const handleSendCampaign = async (e: React.FormEvent) => {
    e.preventDefault();
    setSendingCamp(true);
    try {
      const res = await fetch("/api/v1/admin/email/campaigns/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          segment,
          subject: campSubject.trim(),
          headline: campHeadline.trim(),
          body_text: campBody.trim(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.detail?.error?.message || "Failed to queue campaign.");
      toast.success(`Queued ${data.queued_count} campaign email(s).`);
      setCampSubject("");
      setCampHeadline("");
      setCampBody("");
      loadAll();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Could not send campaign.");
    } finally {
      setSendingCamp(false);
    }
  };

  const handleAddSuppression = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/v1/admin/email/suppressions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ email: newSupEmail.trim(), reason: "manual" }),
    });
    if (res.ok) {
      toast.success("Email added to suppression list.");
      setNewSupEmail("");
      loadAll();
    }
  };

  const handleRemoveSuppression = async (id: string) => {
    const res = await fetch(`/api/v1/admin/email/suppressions/${id}`, {
      method: "DELETE",
      credentials: "include",
    });
    if (res.ok) {
      toast.success("Suppression removed.");
      loadAll();
    }
  };

  return (
    <div className="space-y-5">
      {overview && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 text-xs">
          <div className="glass-surface rounded-xl p-3">
            <span className="text-[11px] text-muted-foreground">Queued</span>
            <p className="text-lg font-semibold tabular-nums">{overview.queued}</p>
          </div>
          <div className="glass-surface rounded-xl p-3">
            <span className="text-[11px] text-muted-foreground">Sent</span>
            <p className="text-lg font-semibold tabular-nums text-emerald-600">{overview.sent}</p>
          </div>
          <div className="glass-surface rounded-xl p-3">
            <span className="text-[11px] text-muted-foreground">Failed</span>
            <p className="text-lg font-semibold tabular-nums text-rose-600">{overview.failed}</p>
          </div>
          <div className="glass-surface rounded-xl p-3">
            <span className="text-[11px] text-muted-foreground">Unconfigured</span>
            <p className="text-lg font-semibold tabular-nums text-amber-600">{overview.skipped_unconfigured}</p>
          </div>
          <div className="glass-surface rounded-xl p-3">
            <span className="text-[11px] text-muted-foreground">Suppressed</span>
            <p className="text-lg font-semibold tabular-nums">{overview.suppressions_count}</p>
          </div>
          <div className="glass-surface rounded-xl p-3">
            <span className="text-[11px] text-muted-foreground">Provider</span>
            <p className="text-lg font-semibold uppercase">{overview.provider}</p>
          </div>
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        {(["queue", "automations", "campaigns", "suppressions"] as const).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTab(t)}
            className={cn(
              "rounded-xl px-3.5 py-2 text-xs font-medium capitalize transition-colors",
              tab === t ? "bg-primary text-primary-foreground" : "glass-surface text-muted-foreground hover:text-foreground"
            )}
          >
            {t}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="glass-surface rounded-2xl p-10 flex justify-center">
          <Loader2 className="size-5 animate-spin text-primary" />
        </div>
      ) : (
        <>
          {tab === "queue" && (
            <div className="glass-surface rounded-[20px] p-5 space-y-4 overflow-x-auto">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold flex items-center gap-2">
                  <Mail className="size-4 text-primary" />
                  Persistent Email Queue
                </h2>
                <Button size="sm" onClick={handleProcessQueue} className="h-8 text-xs gap-1.5">
                  <Play className="size-3.5" />
                  Process Due Emails
                </Button>
              </div>
              <table className="w-full text-xs">
                <thead className="border-b border-border text-left text-muted-foreground">
                  <tr>
                    <th className="py-2 pr-3">Recipient</th>
                    <th className="py-2 px-2">Subject</th>
                    <th className="py-2 px-2">Category</th>
                    <th className="py-2 px-2">Status</th>
                    <th className="py-2 px-2">Attempts</th>
                    <th className="py-2 pl-2">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                  {queue.length === 0 ? (
                    <tr><td colSpan={6} className="py-6 text-center text-muted-foreground">Queue is empty.</td></tr>
                  ) : (
                    queue.map((q) => (
                      <tr key={q.id}>
                        <td className="py-2 pr-3 font-medium">{q.recipient_email}</td>
                        <td className="py-2 px-2">{q.subject}</td>
                        <td className="py-2 px-2 capitalize">{q.category}</td>
                        <td className="py-2 px-2"><Badge variant="outline" className="text-[10px]">{q.status}</Badge></td>
                        <td className="py-2 px-2 tabular-nums">{q.attempts}/{q.max_attempts}</td>
                        <td className="py-2 pl-2">
                          {q.status !== "sent" && (
                            <Button variant="ghost" size="sm" className="h-7 text-[11px]" onClick={() => handleRetry(q.id)}>
                              <RefreshCw className="size-3 mr-1" />
                              Retry
                            </Button>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}

          {tab === "automations" && (
            <div className="glass-surface rounded-[20px] p-5 space-y-3">
              <h2 className="text-base font-semibold">Email Automation Rules</h2>
              <p className="text-xs text-muted-foreground">
                Mandatory security and billing triggers are protected from accidental disabling.
              </p>
              <div className="divide-y divide-border/60">
                {rules.map((r) => (
                  <div key={r.id} className="flex items-center justify-between gap-4 py-3 text-xs">
                    <div>
                      <p className="font-medium flex items-center gap-2">
                        {r.name}
                        {r.is_mandatory && (
                          <Badge variant="secondary" className="text-[10px] gap-1">
                            <ShieldAlert className="size-2.5" />
                            Mandatory
                          </Badge>
                        )}
                      </p>
                      <p className="text-[11px] text-muted-foreground capitalize">
                        {r.category} · Delay: {r.delay_minutes}m · Cooldown: {r.cooldown_hours}h
                      </p>
                    </div>
                    <Switch checked={r.is_enabled} disabled={r.is_mandatory} onCheckedChange={() => handleToggleRule(r)} />
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab === "campaigns" && (
            <form onSubmit={handleSendCampaign} className="glass-surface rounded-[20px] p-5 space-y-4 max-w-2xl">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold">Queue Marketing Email Campaign</h2>
                {previewCount !== null && (
                  <Badge variant="outline" className="text-xs tabular-nums">
                    {previewCount} eligible recipient{previewCount === 1 ? "" : "s"}
                  </Badge>
                )}
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Audience Segment</Label>
                <select value={segment} onChange={(e) => setSegment(e.target.value)} className="h-9 w-full rounded-md border border-input bg-background px-2 text-xs">
                  <option value="free_users">Registered Free Users</option>
                  <option value="pro_users">Active Pro Subscribers</option>
                  <option value="all">All Marketing-Eligible Users</option>
                </select>
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Subject</Label>
                <Input value={campSubject} onChange={(e) => setCampSubject(e.target.value)} required className="h-9 text-xs" />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Headline</Label>
                <Input value={campHeadline} onChange={(e) => setCampHeadline(e.target.value)} required className="h-9 text-xs" />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Body Text</Label>
                <textarea rows={4} value={campBody} onChange={(e) => setCampBody(e.target.value)} required className="w-full rounded-md border border-input bg-background px-3 py-2 text-xs" />
              </div>
              <Button type="submit" size="sm" disabled={sendingCamp} className="text-xs gap-1.5">
                <Send className="size-3.5" />
                Queue Campaign Emails
              </Button>
            </form>
          )}

          {tab === "suppressions" && (
            <div className="glass-surface rounded-[20px] p-5 space-y-4">
              <form onSubmit={handleAddSuppression} className="flex gap-2 max-w-md">
                <Input type="email" value={newSupEmail} onChange={(e) => setNewSupEmail(e.target.value)} placeholder="user@example.com" required className="h-9 text-xs" />
                <Button type="submit" size="sm" className="h-9 text-xs shrink-0">Suppress</Button>
              </form>
              <div className="divide-y divide-border/60 text-xs">
                {suppressions.map((s) => (
                  <div key={s.id} className="flex items-center justify-between py-2.5">
                    <div>
                      <p className="font-medium">{s.email}</p>
                      <p className="text-[11px] text-muted-foreground capitalize">{s.reason} · {s.source}</p>
                    </div>
                    <Button variant="ghost" size="sm" className="h-7 text-rose-600" onClick={() => handleRemoveSuppression(s.id)}>
                      <Trash2 className="size-3.5" />
                    </Button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
