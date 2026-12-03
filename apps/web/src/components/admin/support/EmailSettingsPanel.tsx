"use client";

import React, { useEffect, useState } from "react";
import { Settings, Save, Send, Loader2, AlertCircle, CheckCircle2 } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription } from "@/components/ui/alert";

export function EmailSettingsPanel() {
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const [smtpHost, setSmtpHost] = useState("");
  const [smtpPort, setSmtpPort] = useState("587");
  const [encryptionMode, setEncryptionMode] = useState("starttls");
  const [smtpUsername, setSmtpUsername] = useState("");
  const [smtpPassword, setSmtpPassword] = useState("");
  const [hasPassword, setHasPassword] = useState(false);
  const [senderName, setSenderName] = useState("PDFNext Support");
  const [senderEmail, setSenderEmail] = useState("");
  const [adminNotificationEmail, setAdminNotificationEmail] = useState("");
  const [isConfigured, setIsConfigured] = useState(false);

  const [testRecipient, setTestRecipient] = useState("");
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(null);

  useEffect(() => {
    fetch("/api/v1/admin/support/email-settings", { credentials: "include" })
      .then((res) => res.json())
      .then((data) => {
        setSmtpHost(data.smtp_host || "");
        setSmtpPort(String(data.smtp_port || 587));
        setEncryptionMode(data.encryption_mode || "starttls");
        setSmtpUsername(data.smtp_username || "");
        setHasPassword(Boolean(data.has_password));
        setSenderName(data.sender_name || "PDFNext Support");
        setSenderEmail(data.sender_email || "");
        setAdminNotificationEmail(data.admin_notification_email || "");
        setIsConfigured(Boolean(data.is_configured));
      })
      .finally(() => setLoading(false));
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/v1/admin/support/email-settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          smtp_host: smtpHost.trim(),
          smtp_port: Number(smtpPort) || 587,
          encryption_mode: encryptionMode,
          smtp_username: smtpUsername.trim(),
          smtp_password: smtpPassword ? smtpPassword : null,
          sender_name: senderName.trim() || "PDFNext Support",
          sender_email: senderEmail.trim(),
          admin_notification_email: adminNotificationEmail.trim(),
        }),
      });
      if (!res.ok) throw new Error("Failed to save email settings.");
      const data = await res.json();
      setHasPassword(Boolean(data.has_password));
      setIsConfigured(Boolean(data.is_configured));
      setSmtpPassword("");
      setFeedback({ type: "success", text: "Email settings saved securely." });
    } catch (err: unknown) {
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "Failed to save settings.",
      });
    } finally {
      setBusy(false);
    }
  };

  const handleTest = async () => {
    if (!testRecipient.trim()) return;
    setBusy(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/v1/admin/support/email-settings/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ recipient_email: testRecipient.trim() }),
      });
      const data = await res.json();
      if (data.sent) {
        setFeedback({ type: "success", text: `Test email delivered to ${testRecipient}.` });
      } else {
        setFeedback({
          type: "error",
          text: `Test email failed (${data.status}): ${data.error || "Verify SMTP host, port, and credentials."}`,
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
    <Card>
      <CardHeader className="pb-3 border-b flex flex-row items-center justify-between">
        <div>
          <CardTitle className="text-base font-semibold flex items-center gap-2">
            <Settings className="size-4 text-primary" />
            SMTP &amp; Email Settings
          </CardTitle>
          <CardDescription className="text-xs mt-0.5">
            Configure outbound SMTP credentials for support notifications. Passwords are encrypted at rest and never exposed in API responses.
          </CardDescription>
        </div>
        <Badge variant={isConfigured ? "default" : "secondary"} className="text-[11px]">
          {isConfigured ? "Configured" : "Not Configured"}
        </Badge>
      </CardHeader>

      <CardContent className="pt-5 space-y-6">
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

        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="space-y-1.5 sm:col-span-2">
              <Label className="text-xs">SMTP Host</Label>
              <Input
                placeholder="smtp.example.com"
                value={smtpHost}
                onChange={(e) => setSmtpHost(e.target.value)}
                className="h-9 text-xs"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">SMTP Port</Label>
              <Input
                type="number"
                value={smtpPort}
                onChange={(e) => setSmtpPort(e.target.value)}
                className="h-9 text-xs"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="space-y-1.5">
              <Label className="text-xs">Encryption Mode</Label>
              <select
                value={encryptionMode}
                onChange={(e) => setEncryptionMode(e.target.value)}
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-xs"
              >
                <option value="starttls">STARTTLS (Port 587)</option>
                <option value="ssl">SSL / TLS (Port 465)</option>
                <option value="none">None (Plain)</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">SMTP Username</Label>
              <Input
                placeholder="mailer@example.com"
                value={smtpUsername}
                onChange={(e) => setSmtpUsername(e.target.value)}
                className="h-9 text-xs"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">
                SMTP Password {hasPassword && <span className="text-emerald-600">(Saved)</span>}
              </Label>
              <Input
                type="password"
                placeholder={hasPassword ? "Leave blank to keep existing" : "Enter SMTP password"}
                value={smtpPassword}
                onChange={(e) => setSmtpPassword(e.target.value)}
                className="h-9 text-xs"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="space-y-1.5">
              <Label className="text-xs">Sender Name</Label>
              <Input
                value={senderName}
                onChange={(e) => setSenderName(e.target.value)}
                className="h-9 text-xs"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Sender Email</Label>
              <Input
                type="email"
                placeholder="support@yourdomain.com"
                value={senderEmail}
                onChange={(e) => setSenderEmail(e.target.value)}
                className="h-9 text-xs"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Admin Notification Email</Label>
              <Input
                type="email"
                placeholder="admin@yourdomain.com"
                value={adminNotificationEmail}
                onChange={(e) => setAdminNotificationEmail(e.target.value)}
                className="h-9 text-xs"
              />
            </div>
          </div>

          <div className="flex justify-end pt-2">
            <Button
              type="submit"
              size="sm"
              disabled={busy}
              className="h-9 text-xs gap-1.5 bg-[#2563EB] hover:bg-blue-700 text-white"
            >
              {busy ? <Loader2 className="size-3.5 animate-spin" /> : <Save className="size-3.5" />}
              <span>Save Email Settings</span>
            </Button>
          </div>
        </form>

        <div className="pt-4 border-t space-y-2">
          <Label className="text-xs font-semibold">Test SMTP Delivery</Label>
          <div className="flex flex-col sm:flex-row gap-2.5">
            <Input
              type="email"
              placeholder="Recipient email for test..."
              value={testRecipient}
              onChange={(e) => setTestRecipient(e.target.value)}
              className="h-9 text-xs flex-1"
            />
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={busy || !testRecipient.trim()}
              onClick={handleTest}
              className="h-9 text-xs gap-1.5 shrink-0"
            >
              <Send className="size-3.5" />
              <span>Send Test Email</span>
            </Button>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
