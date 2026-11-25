"use client";

import { useState } from "react";
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Mail, MessageSquare, Send, CheckCircle2 } from "lucide-react";

export default function ContactPage() {
  const [submitted, setSubmitted] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
  };

  return (
    <div className="max-w-2xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16 space-y-8">
      <div className="text-center space-y-2">
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">Contact &amp; support</h1>
        <p className="text-xs sm:text-sm text-slate-600 dark:text-on-surface-variant">
          Have a question, feedback, or need technical assistance? We are here to help.
        </p>
      </div>

      <Card className="border border-border/80 shadow-xs">
        <CardHeader className="pb-3">
          <CardTitle className="text-base font-semibold flex items-center gap-2">
            <MessageSquare className="size-4 text-primary" /> Send us a message
          </CardTitle>
          <CardDescription className="text-xs">
            We typically respond to inquiries within 24 business hours.
          </CardDescription>
        </CardHeader>
        {submitted ? (
          <CardContent className="py-8 text-center space-y-4">
            <div className="flex justify-center">
              <CheckCircle2 className="size-10 text-success" />
            </div>
            <h3 className="text-base font-semibold text-foreground">Message received</h3>
            <p className="text-xs text-muted-foreground">
              Your inquiry has been received. Our engineering team will review it and reply to{" "}
              <strong className="text-foreground">{email}</strong> shortly.
            </p>
          </CardContent>
        ) : (
          <form onSubmit={handleSubmit}>
            <CardContent className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="contactName" className="text-xs">Name</Label>
                  <Input
                    id="contactName"
                    placeholder="Jane Doe"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="h-8 text-xs"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="contactEmail" className="text-xs">Email address</Label>
                  <Input
                    id="contactEmail"
                    type="email"
                    placeholder="you@example.com"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="h-8 text-xs"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="contactSubject" className="text-xs">Subject</Label>
                <Input
                  id="contactSubject"
                  placeholder="Bug report, feedback, or billing question"
                  required
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  className="h-8 text-xs"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="contactMessage" className="text-xs">Message</Label>
                <textarea
                  id="contactMessage"
                  className="flex min-h-[120px] w-full rounded-md border border-input bg-background px-3 py-2 text-xs placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
                  placeholder="Describe your issue or feedback in detail..."
                  required
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                />
              </div>
            </CardContent>
            <CardFooter>
              <Button type="submit" className="w-full h-8 text-xs font-medium">
                <Send className="mr-1.5 size-3.5" /> Send message
              </Button>
            </CardFooter>
          </form>
        )}
      </Card>
    </div>
  );
}
