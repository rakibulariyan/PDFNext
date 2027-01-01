"use client";

import Image from "next/image";
import { motion } from "motion/react";
import {
  Github,
  Globe,
  Linkedin,
  Facebook,
  Instagram,
  Youtube,
  ArrowUpRight,
  User,
} from "lucide-react";
import type { FounderInfo, SocialLink } from "@/config/about";

interface FounderProfileProps {
  founder: FounderInfo;
}

const SOCIAL_ICON_MAP: Record<SocialLink["id"], React.ComponentType<{ className?: string }>> = {
  github: Github,
  website: Globe,
  linkedin: Linkedin,
  facebook: Facebook,
  instagram: Instagram,
  youtube: Youtube,
};

export function FounderProfile({ founder }: FounderProfileProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-60px" }}
      transition={{ duration: 0.4, ease: "easeOut" }}
      className="rounded-2xl border border-slate-200/90 dark:border-white/[0.08] bg-white dark:bg-surface-container-lowest/90 p-6 sm:p-8 lg:p-10 shadow-card-elevation dark:shadow-sm"
    >
      <div className="grid grid-cols-1 md:grid-cols-12 gap-8 lg:gap-10 items-start">
        {/* Portrait Column */}
        <div className="md:col-span-4 flex flex-col items-center md:items-start gap-4">
          <div className="group relative w-full max-w-[260px] aspect-[4/5] rounded-2xl overflow-hidden border border-slate-200/90 dark:border-white/[0.1] bg-slate-50 dark:bg-surface-container-low shadow-xs">
            {founder.imageSrc ? (
              <Image
                src={founder.imageSrc}
                alt={`${founder.name} — ${founder.designation}`}
                fill
                sizes="(max-width: 768px) 260px, 260px"
                priority
                className="object-cover object-top transition-transform duration-300 ease-out group-hover:scale-[1.03] motion-reduce:transform-none"
              />
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center gap-4 p-6 transition-transform duration-300 ease-out group-hover:scale-[1.03] motion-reduce:transform-none">
                <div
                  aria-hidden="true"
                  className="w-24 h-24 rounded-2xl bg-blue-50 dark:bg-blue-500/15 border border-blue-200/70 dark:border-blue-500/30 flex items-center justify-center text-[#2563EB] dark:text-blue-400 shadow-xs"
                >
                  <span className="font-mono text-2xl font-bold tracking-tight">
                    {founder.initials}
                  </span>
                </div>
                <div className="text-center space-y-1">
                  <p className="text-sm font-semibold text-[#161616] dark:text-white">
                    {founder.name}
                  </p>
                  <p className="inline-flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    <User className="size-3" />
                    <span>Founder Portrait</span>
                  </p>
                </div>
              </div>
            )}
          </div>

          {/* Verified Social Links */}
          {founder.socialLinks.length > 0 && (
            <div className="flex flex-wrap items-center justify-center md:justify-start gap-2.5 w-full max-w-[260px]">
              {founder.socialLinks.map((link) => {
                const Icon = SOCIAL_ICON_MAP[link.id];
                return (
                  <a
                    key={link.id}
                    href={link.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`${founder.name} on ${link.label}`}
                    className="group inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-surface-container-low/70 hover:border-[#2563EB]/50 dark:hover:border-blue-500/40 text-xs font-medium text-[#161616] dark:text-slate-200 hover:text-[#2563EB] dark:hover:text-blue-400 shadow-xs transition-all duration-200 hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
                  >
                    <Icon className="size-4 transition-transform duration-200 group-hover:scale-110" />
                    <span>{link.label}</span>
                    <ArrowUpRight className="size-3.5 text-slate-400 group-hover:text-[#2563EB] dark:group-hover:text-blue-400 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                  </a>
                );
              })}
            </div>
          )}
        </div>

        {/* Biography Column */}
        <div className="md:col-span-8 flex flex-col gap-5">
          <div className="space-y-1.5 border-b border-slate-100 dark:border-white/[0.06] pb-4">
            <span className="text-xs font-mono font-semibold uppercase tracking-wider text-[#2563EB] dark:text-blue-400">
              Meet the Founder
            </span>
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#161616] dark:text-white">
              {founder.name}
            </h2>
            <p className="text-sm font-medium text-slate-600 dark:text-slate-300">
              {founder.designation}
            </p>
          </div>

          <div className="space-y-3.5 text-sm sm:text-[15px] text-slate-600 dark:text-on-surface-variant leading-relaxed">
            {founder.bio.map((paragraph, index) => (
              <p key={index}>{paragraph}</p>
            ))}
          </div>
        </div>
      </div>
    </motion.div>
  );
}
