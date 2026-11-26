"use client";

import React, { useEffect, useState } from "react";
import {
  FileText,
  Save,
  Eye,
  RotateCcw,
  Plus,
  Trash2,
  Loader2,
  AlertCircle,
  CheckCircle2,
  History,
} from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import type { LegalSection, LegalSlug } from "@/config/legal";
import { LegalPageLayout } from "@/components/legal/LegalPageLayout";

interface RevisionItem {
  id: string;
  version: number;
  title: string;
  last_updated_label: string;
  is_published: boolean;
  change_note?: string | null;
  created_at: string;
}

interface LegalAdminDetail {
  id: string;
  slug: LegalSlug;
  title: string;
  description: string;
  last_updated_label: string;
  sections: LegalSection[];
  is_published: boolean;
  version: number;
  updated_at: string;
  revisions: RevisionItem[];
}

const SLUG_OPTIONS: Array<{ slug: LegalSlug; label: string }> = [
  { slug: "privacy-policy", label: "Privacy Policy" },
  { slug: "terms-of-service", label: "Terms of Service" },
  { slug: "refund-policy", label: "Refund Policy" },
];

export function LegalContentPanel() {
  const [activeSlug, setActiveSlug] = useState<LegalSlug>("privacy-policy");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [previewMode, setPreviewMode] = useState(false);

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [lastUpdatedLabel, setLastUpdatedLabel] = useState("");
  const [isPublished, setIsPublished] = useState(true);
  const [version, setVersion] = useState(1);
  const [sections, setSections] = useState<LegalSection[]>([]);
  const [revisions, setRevisions] = useState<RevisionItem[]>([]);
  const [changeNote, setChangeNote] = useState("");
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const loadDoc = async (slug: LegalSlug) => {
    setLoading(true);
    setFeedback(null);
    setPreviewMode(false);
    try {
      const res = await fetch(`/api/v1/admin/legal/${slug}`, { credentials: "include" });
      if (res.ok) {
        const data: LegalAdminDetail = await res.json();
        setTitle(data.title);
        setDescription(data.description);
        setLastUpdatedLabel(data.last_updated_label);
        setIsPublished(data.is_published);
        setVersion(data.version);
        setSections(data.sections || []);
        setRevisions(data.revisions || []);
        setChangeNote("");
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDoc(activeSlug);
  }, [activeSlug]);

  const updateSection = (idx: number, patch: Partial<LegalSection>) => {
    setSections((prev) =>
      prev.map((sec, i) => (i === idx ? { ...sec, ...patch } : sec))
    );
  };

  const addSection = () => {
    const nextNum = sections.length + 1;
    setSections((prev) => [
      ...prev,
      {
        id: `section-${nextNum}`,
        title: `${nextNum}. New Section`,
        paragraphs: [""],
        bullets: [],
      },
    ]);
  };

  const removeSection = (idx: number) => {
    if (sections.length <= 1) return;
    setSections((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    try {
      const res = await fetch(`/api/v1/admin/legal/${activeSlug}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          title: title.trim(),
          description: description.trim(),
          last_updated_label: lastUpdatedLabel.trim(),
          sections,
          is_published: isPublished,
          change_note: changeNote.trim() || undefined,
        }),
      });
      if (!res.ok) throw new Error("Failed to save legal document.");
      const updated: LegalAdminDetail = await res.json();
      setVersion(updated.version);
      setRevisions(updated.revisions);
      setChangeNote("");
      setFeedback({ type: "success", text: `Saved version ${updated.version} successfully.` });
    } catch (err: unknown) {
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "Save failed.",
      });
    } finally {
      setBusy(false);
    }
  };

  const handleRestore = async (revId: string, revVersion: number) => {
    if (!window.confirm(`Restore revision v${revVersion} as a new version?`)) return;
    setBusy(true);
    setFeedback(null);
    try {
      const res = await fetch(`/api/v1/admin/legal/${activeSlug}/restore/${revId}`, {
        method: "POST",
        credentials: "include",
      });
      if (!res.ok) throw new Error("Failed to restore revision.");
      await loadDoc(activeSlug);
      setFeedback({ type: "success", text: `Restored content from v${revVersion}.` });
    } catch (err: unknown) {
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "Restore failed.",
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Document Selector */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {SLUG_OPTIONS.map((opt) => (
            <button
              key={opt.slug}
              type="button"
              onClick={() => setActiveSlug(opt.slug)}
              className={`px-3.5 py-2 rounded-xl text-xs font-medium border transition-colors ${
                activeSlug === opt.slug
                  ? "bg-[#2563EB] text-white border-[#2563EB] font-semibold"
                  : "bg-card text-muted-foreground hover:text-foreground border-border"
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => setPreviewMode((p) => !p)}
          className="h-9 text-xs gap-1.5"
        >
          <Eye className="size-3.5" />
          <span>{previewMode ? "Back to Editor" : "Preview Page"}</span>
        </Button>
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

      {loading ? (
        <div className="py-12 flex justify-center">
          <Loader2 className="size-6 animate-spin text-primary" />
        </div>
      ) : previewMode ? (
        <Card>
          <CardContent className="p-4 sm:p-6">
            <LegalPageLayout
              syncFromApi={false}
              initialDoc={{
                slug: activeSlug,
                title,
                description,
                last_updated_label: lastUpdatedLabel,
                sections,
              }}
            />
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Editor */}
          <Card className="lg:col-span-8">
            <CardHeader className="pb-3 border-b flex flex-row items-center justify-between">
              <div>
                <CardTitle className="text-base font-semibold flex items-center gap-2">
                  <FileText className="size-4 text-primary" />
                  Edit {title}
                </CardTitle>
                <CardDescription className="text-xs mt-0.5">
                  Version {version} · Changes are saved with revision history
                </CardDescription>
              </div>
              <Badge variant={isPublished ? "default" : "secondary"} className="text-[11px]">
                {isPublished ? "Published" : "Unpublished"}
              </Badge>
            </CardHeader>

            <CardContent className="pt-5">
              <form onSubmit={handleSave} className="space-y-5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <Label className="text-xs">Document Title</Label>
                    <Input
                      required
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      className="h-9 text-xs"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs">Last Updated Label</Label>
                    <Input
                      required
                      value={lastUpdatedLabel}
                      onChange={(e) => setLastUpdatedLabel(e.target.value)}
                      className="h-9 text-xs"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs">Introductory Description</Label>
                  <textarea
                    rows={2}
                    required
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    className="flex w-full rounded-md border border-input bg-background px-3 py-2 text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  />
                </div>

                {/* Sections Editor */}
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <Label className="text-xs font-semibold">
                      Sections ({sections.length})
                    </Label>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={addSection}
                      className="h-7 text-xs gap-1"
                    >
                      <Plus className="size-3" />
                      Add Section
                    </Button>
                  </div>

                  {sections.map((sec, idx) => (
                    <div key={idx} className="p-4 rounded-xl border bg-muted/20 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <Input
                          value={sec.title}
                          onChange={(e) => updateSection(idx, { title: e.target.value })}
                          placeholder="Section heading"
                          className="h-8 text-xs font-semibold"
                        />
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          disabled={sections.length <= 1}
                          onClick={() => removeSection(idx)}
                          className="h-8 px-2 text-destructive hover:text-destructive shrink-0"
                        >
                          <Trash2 className="size-3.5" />
                        </Button>
                      </div>

                      <div className="space-y-1">
                        <Label className="text-[11px] text-muted-foreground">
                          Paragraphs (separate paragraphs with a blank line)
                        </Label>
                        <textarea
                          rows={3}
                          value={sec.paragraphs.join("\n\n")}
                          onChange={(e) =>
                            updateSection(idx, {
                              paragraphs: e.target.value
                                .split(/\n\s*\n/)
                                .map((p) => p.trim())
                                .filter(Boolean),
                            })
                          }
                          className="flex w-full rounded-md border border-input bg-background px-3 py-2 text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        />
                      </div>

                      <div className="space-y-1">
                        <Label className="text-[11px] text-muted-foreground">
                          Bullet Points (one per line, optional)
                        </Label>
                        <textarea
                          rows={2}
                          value={(sec.bullets || []).join("\n")}
                          onChange={(e) =>
                            updateSection(idx, {
                              bullets: e.target.value
                                .split("\n")
                                .map((b) => b.trim())
                                .filter(Boolean),
                            })
                          }
                          className="flex w-full rounded-md border border-input bg-background px-3 py-2 text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        />
                      </div>
                    </div>
                  ))}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t items-center">
                  <Input
                    placeholder="Optional revision note (e.g. Updated retention section)"
                    value={changeNote}
                    onChange={(e) => setChangeNote(e.target.value)}
                    className="h-9 text-xs"
                  />
                  <div className="flex items-center justify-between sm:justify-end gap-4">
                    <label className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer">
                      <input
                        type="checkbox"
                        checked={isPublished}
                        onChange={(e) => setIsPublished(e.target.checked)}
                        className="rounded border-input"
                      />
                      <span>Published</span>
                    </label>
                    <Button
                      type="submit"
                      size="sm"
                      disabled={busy}
                      className="h-9 text-xs gap-1.5 bg-[#2563EB] hover:bg-blue-700 text-white"
                    >
                      {busy ? <Loader2 className="size-3.5 animate-spin" /> : <Save className="size-3.5" />}
                      <span>Save &amp; Publish</span>
                    </Button>
                  </div>
                </div>
              </form>
            </CardContent>
          </Card>

          {/* Revision History */}
          <Card className="lg:col-span-4">
            <CardHeader className="pb-3 border-b">
              <CardTitle className="text-sm font-semibold flex items-center gap-2">
                <History className="size-4 text-primary" />
                Revision History ({revisions.length})
              </CardTitle>
            </CardHeader>
            <CardContent className="pt-4 space-y-2.5 max-h-[540px] overflow-y-auto">
              {revisions.map((rev) => (
                <div key={rev.id} className="p-3 rounded-xl border space-y-1.5 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-mono font-semibold">v{rev.version}</span>
                    <span className="text-[11px] text-muted-foreground">
                      {new Date(rev.created_at).toLocaleDateString()}
                    </span>
                  </div>
                  {rev.change_note && (
                    <p className="text-[11px] text-muted-foreground">{rev.change_note}</p>
                  )}
                  {rev.version !== version && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={busy}
                      onClick={() => handleRestore(rev.id, rev.version)}
                      className="h-7 text-[11px] gap-1 w-full mt-1"
                    >
                      <RotateCcw className="size-3" />
                      Restore v{rev.version}
                    </Button>
                  )}
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
