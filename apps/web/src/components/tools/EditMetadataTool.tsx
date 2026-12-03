"use client";

import React, { useState } from "react";
import { PDFDocument } from "pdf-lib";
import {
  FileText,
  Download,
  Loader2,
  CheckCircle2,
  AlertCircle,
  FileEdit,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { Dropzone } from "./Dropzone";
import { formatBytes } from "@/lib/utils";
import { ProcessingResultScreen } from "./ProcessingResultScreen";

export function EditMetadataTool() {
  const [file, setFile] = useState<File | null>(null);
  const [title, setTitle] = useState("");
  const [author, setAuthor] = useState("");
  const [subject, setSubject] = useState("");
  const [keywords, setKeywords] = useState("");
  const [creator, setCreator] = useState("");
  const [producer, setProducer] = useState("");

  const [isProcessing, setIsProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [statusMessage, setStatusMessage] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [downloadUrl, setDownloadUrl] = useState<string | null>(null);
  const [downloadFileName, setDownloadFileName] = useState("");
  const [metadataBuffer, setMetadataBuffer] = useState<ArrayBuffer | null>(null);
  const [metadataSizeBytes, setMetadataSizeBytes] = useState<number | undefined>(undefined);
  const [pageCount, setPageCount] = useState<number | undefined>(undefined);

  const handleFileSelected = async (files: File[]) => {
    if (files.length === 0) return;
    const selected = files[0];
    setErrorMessage(null);
    setDownloadUrl(null);

    try {
      const buffer = await selected.arrayBuffer();
      const doc = await PDFDocument.load(buffer, { ignoreEncryption: true });

      setFile(selected);
      setPageCount(doc.getPageCount());
      setTitle(doc.getTitle() || "");
      setAuthor(doc.getAuthor() || "");
      setSubject(doc.getSubject() || "");
      setKeywords(doc.getKeywords() || "");
      setCreator(doc.getCreator() || "");
      setProducer(doc.getProducer() || "");
    } catch {
      setErrorMessage(
        `Failed to parse "${selected.name}". Ensure it is a valid, unencrypted PDF.`
      );
    }
  };

  const handleSaveMetadata = async () => {
    if (!file) return;

    setIsProcessing(true);
    setProgress(25);
    setStatusMessage("Writing document metadata fields...");
    setErrorMessage(null);

    try {
      const buffer = await file.arrayBuffer();
      const doc = await PDFDocument.load(buffer);

      if (title.trim()) doc.setTitle(title.trim());
      if (author.trim()) doc.setAuthor(author.trim());
      if (subject.trim()) doc.setSubject(subject.trim());
      if (keywords.trim()) {
        const kwArray = keywords.split(",").map((k) => k.trim()).filter(Boolean);
        doc.setKeywords(kwArray);
      }
      if (creator.trim()) doc.setCreator(creator.trim());
      if (producer.trim()) doc.setProducer(producer.trim());

      doc.setModificationDate(new Date());

      setProgress(75);
      setStatusMessage("Saving updated PDF...");

      const pdfBytes = await doc.save();
      const rawBuffer = pdfBytes.buffer as ArrayBuffer;
      const blob = new Blob([rawBuffer], { type: "application/pdf" });
      const url = URL.createObjectURL(blob);

      setMetadataBuffer(rawBuffer);
      setMetadataSizeBytes(blob.size);
      setDownloadUrl(url);
      const baseName = file.name.replace(/\.pdf$/i, "");
      setDownloadFileName(`${baseName}_updated.pdf`);
      setProgress(100);
      setStatusMessage("Metadata updated successfully!");
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to update metadata.";
      setErrorMessage(msg);
    } finally {
      setIsProcessing(false);
    }
  };

  const resetAll = () => {
    if (downloadUrl) URL.revokeObjectURL(downloadUrl);
    setFile(null);
    setTitle("");
    setAuthor("");
    setSubject("");
    setKeywords("");
    setCreator("");
    setProducer("");
    setDownloadUrl(null);
    setMetadataBuffer(null);
    setMetadataSizeBytes(undefined);
    setPageCount(undefined);
    setErrorMessage(null);
    setProgress(0);
  };

  if (downloadUrl && file) {
    return (
      <ProcessingResultScreen
        title="Metadata Updated Successfully"
        statusDescription={`Updated document properties and timestamps for "${file.name}".`}
        downloadUrl={downloadUrl}
        downloadFileName={downloadFileName}
        originalFileName={file.name}
        pdfBuffer={metadataBuffer}
        fileSize={metadataSizeBytes}
        pageCount={pageCount}
        toolSlug="edit-metadata"
        onUpdateDownloadFileName={setDownloadFileName}
        onStartOver={resetAll}
        onContinueEditing={() => setDownloadUrl(null)}
      />
    );
  }

  return (
    <div className="w-full max-w-4xl mx-auto flex flex-col gap-6">
      {!file ? (
        <Dropzone
          accept="application/pdf"
          multiple={false}
          maxFiles={1}
          maxSizeMB={50}
          onFilesSelected={handleFileSelected}
        />
      ) : (
        <Card className="border shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between pb-3">
            <div className="flex items-center gap-2">
              <CardTitle className="text-base font-semibold">
                Document Metadata Properties
              </CardTitle>
              <Badge variant="outline" className="text-xs">
                Local Memory Only
              </Badge>
            </div>
            <Button
              variant="ghost"
              size="sm"
              onClick={resetAll}
              disabled={isProcessing}
              className="text-xs text-muted-foreground hover:text-foreground"
            >
              Choose Different File
            </Button>
          </CardHeader>

          <CardContent className="flex flex-col gap-5">
            {/* File info */}
            <div className="flex items-center gap-3 p-3.5 rounded-lg border bg-muted/20">
              <FileText className="size-5 text-primary" />
              <div className="flex flex-col min-w-0">
                <span className="truncate font-semibold text-foreground text-sm">
                  {file.name}
                </span>
                <span className="text-xs text-muted-foreground">
                  {formatBytes(file.size)}
                </span>
              </div>
            </div>

            {/* Form Fields */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="flex flex-col gap-2">
                <Label htmlFor="meta-title" className="text-sm font-semibold">
                  Document Title
                </Label>
                <Input
                  id="meta-title"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Annual Financial Report 2026"
                  disabled={isProcessing}
                />
              </div>

              <div className="flex flex-col gap-2">
                <Label htmlFor="meta-author" className="text-sm font-semibold">
                  Author / Organization
                </Label>
                <Input
                  id="meta-author"
                  value={author}
                  onChange={(e) => setAuthor(e.target.value)}
                  placeholder="e.g. Acme Corporation"
                  disabled={isProcessing}
                />
              </div>

              <div className="flex flex-col gap-2">
                <Label htmlFor="meta-subject" className="text-sm font-semibold">
                  Subject / Summary
                </Label>
                <Input
                  id="meta-subject"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="e.g. Audited Q4 Statements"
                  disabled={isProcessing}
                />
              </div>

              <div className="flex flex-col gap-2">
                <Label htmlFor="meta-keywords" className="text-sm font-semibold">
                  Keywords (comma-separated)
                </Label>
                <Input
                  id="meta-keywords"
                  value={keywords}
                  onChange={(e) => setKeywords(e.target.value)}
                  placeholder="e.g. finance, audit, 2026, taxes"
                  disabled={isProcessing}
                />
              </div>

              <div className="flex flex-col gap-2">
                <Label htmlFor="meta-creator" className="text-sm font-semibold">
                  Creator Application
                </Label>
                <Input
                  id="meta-creator"
                  value={creator}
                  onChange={(e) => setCreator(e.target.value)}
                  placeholder="e.g. PDFNext Desktop"
                  disabled={isProcessing}
                />
              </div>

              <div className="flex flex-col gap-2">
                <Label htmlFor="meta-producer" className="text-sm font-semibold">
                  Producer Engine
                </Label>
                <Input
                  id="meta-producer"
                  value={producer}
                  onChange={(e) => setProducer(e.target.value)}
                  placeholder="e.g. PDFNext Engine v1.0"
                  disabled={isProcessing}
                />
              </div>
            </div>

            {/* Error Display */}
            {errorMessage && (
              <div className="flex items-center gap-2 p-3 text-xs text-destructive bg-destructive/10 rounded-md border border-destructive/20">
                <AlertCircle className="size-4 shrink-0" />
                <span>{errorMessage}</span>
              </div>
            )}

            {/* Progress */}
            {isProcessing && (
              <div className="flex flex-col gap-2">
                <div className="flex justify-between text-xs text-muted-foreground">
                  <span>{statusMessage}</span>
                  <span className="font-semibold">{progress}%</span>
                </div>
                <Progress value={progress} />
              </div>
            )}

            {/* Actions */}
            <div className="pt-2 flex flex-col sm:flex-row items-center justify-between gap-3 border-t">
              <span className="text-xs text-muted-foreground">
                Sanitizes and rewrites metadata properties directly in document binary.
              </span>

              <div className="flex items-center gap-2 w-full sm:w-auto">
                {downloadUrl ? (
                  <Button
                    size="lg"
                    className="w-full sm:w-auto bg-success hover:bg-success/90 text-success-foreground"
                    asChild
                  >
                    <a href={downloadUrl} download={downloadFileName}>
                      <Download className="size-4 mr-2" />
                      Download Updated PDF
                    </a>
                  </Button>
                ) : (
                  <Button
                    size="lg"
                    onClick={handleSaveMetadata}
                    disabled={isProcessing}
                    className="w-full sm:w-auto"
                  >
                    {isProcessing ? (
                      <>
                        <Loader2 className="size-4 mr-2 animate-spin" />
                        Saving...
                      </>
                    ) : (
                      <>
                        <FileEdit className="size-4 mr-2" />
                        Save Document Properties
                      </>
                    )}
                  </Button>
                )}
              </div>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
