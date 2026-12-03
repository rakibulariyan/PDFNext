import type { Metadata } from "next";
import Link from "next/link";
import { getCanonicalUrl } from "@/config/seo";
import {
  HelpCircle,
  Wrench,
  Lightbulb,
  Handshake,
  ArrowUpRight,
  MessageSquare,
} from "lucide-react";
import { ContactForm } from "@/components/contact/ContactForm";

export const metadata: Metadata = {
  title: "Contact Us â€” PDFNext Support",
  description:
    "Have a question, need technical assistance, or want to share feedback? Send a message to the PDFNext team.",
  alternates: {
    canonical: getCanonicalUrl("/contact"),
  },
  openGraph: {
    title: "Contact Us â€” PDFNext Support",
    description:
      "Get in touch with PDFNext for technical support, bug reports, feature requests, or billing questions.",
    url: getCanonicalUrl("/contact"),
    type: "website",
  },
};

const CONTACT_CHANNELS = [
  {
    title: "General Inquiries",
    description:
      "Questions about PDFNext features, browser vs. server tools, or how your documents are handled.",
    icon: HelpCircle,
    ctaLabel: "Browse FAQs",
    href: "/faq",
    external: false,
  },
  {
    title: "Technical Support",
    description:
      "Need help with a specific PDF tool, file limit, or unexpected processing error? Submit a ticket below.",
    icon: Wrench,
    ctaLabel: "Submit Support Ticket",
    href: "#contact-form",
    external: false,
  },
  {
    title: "Product Feedback",
    description:
      "Suggestions for improving existing PDF tools or ideas for new workflows you would like to see.",
    icon: Lightbulb,
    ctaLabel: "Share Feedback",
    href: "#contact-form",
    external: false,
  },
  {
    title: "Business & Partnerships",
    description:
      "For custom software development, enterprise inquiries, or collaborations with BarakWebsoft.",
    icon: Handshake,
    ctaLabel: "Visit BarakWebsoft",
    href: "https://barakwebsoft.com",
    external: true,
  },
] as const;

export default function ContactPage() {
  return (
    <div className="w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16 lg:py-20 space-y-12 sm:space-y-16">
      {/* Hero Section */}
      <header className="text-center space-y-3 max-w-2xl mx-auto">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-50 dark:bg-blue-500/10 border border-blue-200/80 dark:border-blue-500/20 text-xs font-mono font-semibold text-[#2563EB] dark:text-blue-400 uppercase tracking-wider">
          <MessageSquare className="size-3.5" />
          <span>Support Center</span>
        </div>
        <h1 className="text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-[#161616] dark:text-white">
          How Can We Help You?
        </h1>
        <p className="text-sm sm:text-base text-slate-600 dark:text-on-surface-variant leading-relaxed">
          Have a question, need assistance, or want to share feedback? We&apos;d love to hear from you. Send us a message and our team will get back to you.
        </p>
      </header>

      {/* Main Content Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-start">
        {/* Contact Information Cards */}
        <div className="lg:col-span-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-4">
          {CONTACT_CHANNELS.map((channel) => {
            const Icon = channel.icon;
            return (
              <div
                key={channel.title}
                className="rounded-2xl border border-slate-200/90 dark:border-white/[0.08] bg-white dark:bg-surface-container-lowest/90 p-5 shadow-card-elevation dark:shadow-sm flex flex-col gap-3"
              >
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-500/15 border border-blue-100 dark:border-blue-500/20 text-[#2563EB] dark:text-blue-400 flex items-center justify-center shrink-0">
                    <Icon className="size-5" />
                  </div>
                  <h2 className="text-base font-bold text-[#161616] dark:text-white">
                    {channel.title}
                  </h2>
                </div>
                <p className="text-xs sm:text-sm text-slate-600 dark:text-on-surface-variant leading-relaxed">
                  {channel.description}
                </p>
                {channel.external ? (
                  <a
                    href={channel.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#2563EB] dark:text-blue-400 hover:underline w-fit"
                  >
                    <span>{channel.ctaLabel}</span>
                    <ArrowUpRight className="size-3.5" />
                  </a>
                ) : (
                  <Link
                    href={channel.href}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#2563EB] dark:text-blue-400 hover:underline w-fit"
                  >
                    <span>{channel.ctaLabel}</span>
                  </Link>
                )}
              </div>
            );
          })}
        </div>

        {/* Contact Form */}
        <div id="contact-form" className="lg:col-span-7 scroll-mt-24">
          <ContactForm />
        </div>
      </div>
    </div>
  );
}
