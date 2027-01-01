"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Loader2, Mail } from "lucide-react";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";

interface EmailPrefs {
  promotional_offers: boolean;
  product_announcements: boolean;
  usage_tips: boolean;
  feature_updates: boolean;
  newsletters: boolean;
  subscription_offers: boolean;
  unsubscribed_all: boolean;
}

const PREF_ITEMS: Array<{ key: keyof EmailPrefs; label: string; desc: string }> = [
  { key: "promotional_offers", label: "Promotional Offers & Coupons", desc: "Seasonal sales, discounts, and claimed coupon reminders" },
  { key: "subscription_offers", label: "Subscription Offers", desc: "Upgrade discounts and annual savings notifications" },
  { key: "product_announcements", label: "Product Announcements", desc: "Major launches and PDFNext platform updates" },
  { key: "feature_updates", label: "Feature Updates", desc: "New PDF tools, OCR improvements, and editor enhancements" },
  { key: "usage_tips", label: "Usage Tips", desc: "Helpful guides to get more out of PDFNext" },
  { key: "newsletters", label: "Newsletters", desc: "Occasional curated PDF productivity digests" },
];

export function EmailPreferencesSection() {
  const [prefs, setPrefs] = useState<EmailPrefs | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    fetch("/api/v1/email/preferences", { credentials: "include" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data) setPrefs(data);
      })
      .catch(() => {});
  }, []);

  const handleSave = async () => {
    if (!prefs) return;
    setSaving(true);
    try {
      const res = await fetch("/api/v1/email/preferences", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(prefs),
      });
      if (!res.ok) throw new Error("Failed to save preferences.");
      toast.success("Email preferences saved.");
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Could not save preferences.");
    } finally {
      setSaving(false);
    }
  };

  if (!prefs) {
    return null;
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base flex items-center gap-2">
          <Mail className="size-4 text-primary" />
          Email Preferences
        </CardTitle>
        <CardDescription className="text-xs">
          Manage optional marketing emails. Essential security, verification, and billing receipts remain enabled.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {PREF_ITEMS.map((item) => (
          <div key={item.key} className="flex items-center justify-between gap-4 py-1.5 border-b border-border/50 last:border-0">
            <div>
              <p className="text-xs font-medium">{item.label}</p>
              <p className="text-[11px] text-muted-foreground">{item.desc}</p>
            </div>
            <Switch
              checked={Boolean(prefs[item.key]) && !prefs.unsubscribed_all}
              onCheckedChange={(checked) =>
                setPrefs({ ...prefs, [item.key]: checked, unsubscribed_all: checked ? false : prefs.unsubscribed_all })
              }
            />
          </div>
        ))}
      </CardContent>
      <CardFooter>
        <Button type="button" size="sm" onClick={handleSave} disabled={saving} className="text-xs">
          {saving && <Loader2 className="mr-1.5 size-3.5 animate-spin" />}
          Save Email Preferences
        </Button>
      </CardFooter>
    </Card>
  );
}
