"use client";

import React, { useEffect, useState } from "react";
import {
  Mail,
  Eye,
  Save,
  Send,
  Plus,
  Loader2,
  AlertCircle,
  CheckCircle2,
} from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription } from "@/components/ui/alert";

interface EmailTemplateItem {
  id: string;
  name: string;
  identifier: string;
  subject: string;
  html_body: string;
  text_body: string;
  is_active: boolean;
  updated_at: string;
}

const DYNAMIC_VARIABLES = [
  "{{customer_name}}",
  "{{customer_email}}",
  "{{ticket_number}}",
  "{{subject}}",
  "{{inquiry_type}}",
  "{{message}}",
  "{{related_tool}}",
  "{{submission_date}}",
  "{{admin_name}}",
  "{{reply_message}}",
  "{{ticket_status}}",
  "{{support_email}}",
  "{{site_name}}",
  "{{site_url}}",
];

export function EmailTemplatesPanel() {
  const [templates, setTemplates] = useState<EmailTemplateItem[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const [name, setName] = useState("");
  const [identifier, setIdentifier] = useState("");
  const [subject, setSubject] = useState("");
  const [htmlBody, setHtmlBody] = useState("");
  const [textBody, setTextBody] = useState("");
  const [isActive, setIsActive] = useState(true);
  const [isCreating, setIsCreating] = useState(false);

  const [preview, setPreview] = useState<{ subject: string; html_body: string; text_body: string } | null>(null);
  const [testRecipient, setTestRecipient] = useState("");
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const loadTemplates = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/v1/admin/support/templates", { credentials: "include" });
      if (res.ok) {
        const list: EmailTemplateItem[] = await res.json();
        setTemplates(list);
        if (list.length > 0 && !selectedId && !isCreating) {
          selectTemplate(list[0]);
        }
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadTemplates();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const selectTemplate = (tpl: EmailTemplateItem) => {
    setIsCreating(false);
    setSelectedId(tpl.id);
    setName(tpl.name);
    setIdentifier(tpl.identifier);
    setSubject(tpl.subject);
    setHtmlBody(tpl.html_body);
    setTextBody(tpl.text_body);
    setIsActive(tpl.is_active);
    setPreview(null);
    setFeedback(null);
  };

  const startCreateNew = () => {
    setIsCreating(true);
    setSelectedId(null);
    setName("");
    setIdentifier("");
    setSubject("[{{ticket_number}}] {{subject}}");
    setHtmlBody("<p>Hi {{customer_name}},</p><p>{{message}}</p>");
    setTextBody("Hi {{customer_name}},\n\n{{message}}");
    setIsActive(true);
    setPreview(null);
    setFeedback(null);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    try {
      const url = isCreating
        ? "/api/v1/admin/support/templates"
        : `/api/v1/admin/support/templates/${selectedId}`;
      const method = isCreating ? "POST" : "PATCH";
      const payload = isCreating
        ? { name, identifier, subject, html_body: htmlBody, text_body: textBody, is_active: isActive }
        : { name, subject, html_body: htmlBody, text_body: textBody, is_active: isActive };

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.detail?.error?.message || "Failed to save template.");
      }
      setFeedback({ type: "success", text: "Template saved successfully." });
      setIsCreating(false);
      setSelectedId(data.id);
      await loadTemplates();
    } catch (err: unknown) {
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "Save failed.",
      });
    } finally {
      setBusy(false);
    }
  };

  const handlePreview = async () => {
    if (!selectedId) return;
    setBusy(true);
    setFeedback(null);
    try {
      const res = await fetch(`/api/v1/admin/support/templates/${selectedId}/preview`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ subject, html_body: htmlBody, text_body: textBody }),
      });
      if (res.ok) {
        setPreview(await res.json());
      }
    } finally {
      setBusy(false);
    }
  };

  const handleSendTest = async () => {
    if (!selectedId || !testRecipient.trim()) return;
    setBusy(true);
    setFeedback(null);
    try {
      const res = await fetch(`/api/v1/admin/support/templates/${selectedId}/test`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ recipient_email: testRecipient.trim() }),
      });
      const data = await res.json();
      if (data.sent) {
        setFeedback({ type: "success", text: `Test email sent to ${testRecipient}.` });
      } else {
        setFeedback({
          type: "error",
          text: `Test email not sent (${data.status}): ${data.error || "Check Email Settings."}`,
        });
      }
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="py-12 flex justify-center">
        <Loader2 className="size-6 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Template List */}
      <Card className="lg:col-span-4">
        <CardHeader className="pb-3 flex flex-row items-center justify-between">
          <div>
            <CardTitle className="text-sm font-semibold">Email Templates</CardTitle>
            <CardDescription className="text-xs">Manage automated notifications</CardDescription>
          </div>
          <Button type="button" size="sm" variant="outline" className="h-8 text-xs gap-1" onClick={startCreateNew}>
            <Plus className="size-3.5" />
            New
          </Button>
        </CardHeader>
        <CardContent className="space-y-2">
          {templates.map((t) => {
            const active = !isCreating && selectedId === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => selectTemplate(t)}
                className={`w-full text-left p-3 rounded-xl border transition-colors ${
                  active
                    ? "border-[#2563EB] bg-blue-50/60 dark:bg-blue-500/10"
                    : "border-border hover:bg-muted/40"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-foreground truncate">{t.name}</span>
                  <Badge variant={t.is_active ? "default" : "secondary"} className="text-[10px]">
                    {t.is_active ? "Active" : "Inactive"}
                  </Badge>
                </div>
                <p className="text-[11px] font-mono text-muted-foreground mt-1 truncate">
                  {t.identifier}
                </p>
              </button>
            );
          })}
        </CardContent>
      </Card>

      {/* Template Editor */}
      <Card className="lg:col-span-8">
        <CardHeader className="pb-3 border-b">
          <CardTitle className="text-base font-semibold flex items-center gap-2">
            <Mail className="size-4 text-primary" />
            {isCreating ? "Create Email Template" : "Edit Email Template"}
          </CardTitle>
        </CardHeader>
        <CardContent className="pt-5 space-y-5">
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

          {/* Available Dynamic Variables */}
          <div className="p-3 rounded-xl border bg-muted/30 space-y-2">
            <p className="text-[11px] font-semibold text-muted-foreground">
              Available Dynamic Variables (click to append to HTML body):
            </p>
            <div className="flex flex-wrap gap-1.5">
              {DYNAMIC_VARIABLES.map((v) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => setHtmlBody((prev) => `${prev}${v}`)}
                  className="px-2 py-0.5 rounded bg-background border text-[11px] font-mono hover:border-[#2563EB] hover:text-[#2563EB] transition-colors"
                >
                  {v}
                </button>
              ))}
            </div>
          </div>

          <form onSubmit={handleSave} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label className="text-xs">Template Name</Label>
                <Input
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="h-9 text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Identifier (lowercase_snake_case)</Label>
                <Input
                  required
                  disabled={!isCreating}
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  className="h-9 text-xs font-mono"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs">Email Subject</Label>
              <Input
                required
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                className="h-9 text-xs"
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs">HTML Email Body</Label>
              <textarea
                rows={8}
                required
                value={htmlBody}
                onChange={(e) => setHtmlBody(e.target.value)}
                className="flex w-full rounded-md border border-input bg-background px-3 py-2 text-xs font-mono focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs">Plain-Text Email Body</Label>
              <textarea
                rows={4}
                required
                value={textBody}
                onChange={(e) => setTextBody(e.target.value)}
                className="flex w-full rounded-md border border-input bg-background px-3 py-2 text-xs font-mono focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
            </div>

            <div className="flex items-center justify-between pt-1">
              <label className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer">
                <input
                  type="checkbox"
                  checked={isActive}
                  onChange={(e) => setIsActive(e.target.checked)}
                  className="rounded border-input"
                />
                <span>Template Active</span>
              </label>

              <div className="flex items-center gap-2">
                {!isCreating && selectedId && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={busy}
                    onClick={handlePreview}
                    className="h-9 text-xs gap-1.5"
                  >
                    <Eye className="size-3.5" />
                    <span>Preview</span>
                  </Button>
                )}
                <Button
                  type="submit"
                  size="sm"
                  disabled={busy}
                  className="h-9 text-xs gap-1.5 bg-[#2563EB] hover:bg-blue-700 text-white"
                >
                  {busy ? <Loader2 className="size-3.5 animate-spin" /> : <Save className="size-3.5" />}
                  <span>Save Changes</span>
                </Button>
              </div>
            </div>
          </form>

          {/* Test Email */}
          {!isCreating && selectedId && (
            <div className="pt-4 border-t flex flex-col sm:flex-row sm:items-center gap-2.5">
              <Input
                type="email"
                placeholder="Send test email to (e.g. admin@example.com)..."
                value={testRecipient}
                onChange={(e) => setTestRecipient(e.target.value)}
                className="h-9 text-xs flex-1"
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={busy || !testRecipient.trim()}
                onClick={handleSendTest}
                className="h-9 text-xs gap-1.5 shrink-0"
              >
                <Send className="size-3.5" />
                <span>Send Test Email</span>
              </Button>
            </div>
          )}

          {/* Live Preview */}
          {preview && (
            <div className="pt-4 border-t space-y-3">
              <div className="text-xs font-semibold">
                Preview Subject: <span className="font-normal">{preview.subject}</span>
              </div>
              <iframe
                title="Email HTML Preview"
                sandbox=""
                srcDoc={preview.html_body}
                className="w-full h-[420px] rounded-xl border bg-white"
              />
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
