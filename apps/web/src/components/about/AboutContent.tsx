"use client";

import Link from "next/link";
import { motion, MotionConfig } from "motion/react";
import {
  Layers,
  FileText,
  ShieldCheck,
  Users,
  Wrench,
  TrendingUp,
  ArrowRight,
  ArrowUpRight,
  Building2,
  Mail,
} from "lucide-react";
import {
  BARAKWEBSOFT_URL,
  DEVELOPMENT_PHILOSOPHY,
  ECOSYSTEM_PROJECTS,
  FOUNDER_PROFILE,
  type PhilosophyPillar,
} from "@/config/about";
import { FounderProfile } from "@/components/about/FounderProfile";
import { EcosystemShowcase } from "@/components/about/EcosystemShowcase";

const PHILOSOPHY_ICON_MAP: Record<
  PhilosophyPillar["iconName"],
  React.ComponentType<{ className?: string }>
> = {
  users: Users,
  shield: ShieldCheck,
  wrench: Wrench,
  trendingUp: TrendingUp,
};

export function AboutContent() {
  return (
    <MotionConfig reducedMotion="user">
      <div className="flex flex-col w-full">
        {/* 1. About Hero Section */}
        <section className="w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-12 pb-12 sm:pt-16 sm:pb-16 lg:pt-20 lg:pb-20">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
            <motion.div
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35, ease: "easeOut" }}
              className="lg:col-span-7 flex flex-col gap-5"
            >
              <div className="inline-flex w-fit items-center gap-2 px-3 py-1 rounded-full bg-blue-50 dark:bg-blue-500/10 border border-blue-200/80 dark:border-blue-500/20 text-xs font-mono font-semibold text-[#2563EB] dark:text-blue-400">
                <Layers className="size-3.5" />
                <span>PDFNext Â· A BarakWebsoft Product</span>
              </div>

              <h1 className="text-3xl sm:text-5xl font-bold tracking-tight text-[#161616] dark:text-white leading-[1.12]">
                Technology Built with Purpose.
              </h1>

              <p className="text-base sm:text-lg text-slate-600 dark:text-on-surface-variant leading-relaxed max-w-2xl">
                At PDFNext, we believe everyday digital tools should be simple, reliable and accessible. We build practical software experiences that solve real problems without unnecessary complexity.
              </p>

              <p className="text-sm text-slate-500 dark:text-slate-400 leading-relaxed max-w-xl">
                Independently developed within the{" "}
                <a
                  href={BARAKWEBSOFT_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-semibold text-[#2563EB] dark:text-blue-400 hover:underline"
                >
                  BarakWebsoft
                </a>{" "}
                product ecosystem, PDFNext focuses on fast, privacy-conscious document workflows.
              </p>
            </motion.div>

            {/* Subtle Document Productivity Visual Element */}
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4, delay: 0.08, ease: "easeOut" }}
              className="lg:col-span-5"
            >
              <div className="rounded-2xl border border-slate-200/90 dark:border-white/[0.08] bg-white dark:bg-surface-container-lowest/90 p-6 shadow-card-elevation dark:shadow-sm space-y-5">
                <div className="flex items-center justify-between border-b border-slate-100 dark:border-white/[0.06] pb-4">
                  <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-xl bg-blue-50 dark:bg-blue-500/15 border border-blue-100 dark:border-blue-500/20 text-[#2563EB] dark:text-blue-400 flex items-center justify-center">
                      <FileText className="size-4" />
                    </div>
                    <div>
                      <p className="text-xs font-semibold text-[#161616] dark:text-white">
                        Document Architecture
                      </p>
                      <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                        Browser-First Â· Isolated Server
                      </p>
                    </div>
                  </div>
                  <span className="font-mono text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200/80 dark:border-emerald-500/20 px-2.5 py-0.5 rounded-full">
                    Active
                  </span>
                </div>

                <div className="space-y-3 text-xs">
                  <div className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-surface-container-low border border-slate-100 dark:border-white/[0.05]">
                    <span className="font-medium text-[#161616] dark:text-slate-200">
                      Local Browser Tools
                    </span>
                    <span className="font-mono text-slate-500 dark:text-slate-400">
                      0 KB Uploaded
                    </span>
                  </div>
                  <div className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-surface-container-low border border-slate-100 dark:border-white/[0.05]">
                    <span className="font-medium text-[#161616] dark:text-slate-200">
                      Guest-First Access
                    </span>
                    <span className="font-mono text-slate-500 dark:text-slate-400">
                      No Sign-Up Required
                    </span>
                  </div>
                  <div className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-surface-container-low border border-slate-100 dark:border-white/[0.05]">
                    <span className="font-medium text-[#161616] dark:text-slate-200">
                      Server Auto-Purge
                    </span>
                    <span className="font-mono text-slate-500 dark:text-slate-400">
                      60 Min Guest TTL
                    </span>
                  </div>
                </div>
              </div>
            </motion.div>
          </div>
        </section>

        {/* 2. Our Story Section */}
        <section className="w-full border-y border-slate-200/80 dark:border-white/[0.08] bg-white/60 dark:bg-surface-dim/40 py-14 sm:py-20">
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: "-60px" }}
            transition={{ duration: 0.4, ease: "easeOut" }}
            className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6"
          >
            <div className="space-y-2">
              <span className="text-xs font-mono font-semibold uppercase tracking-wider text-[#2563EB] dark:text-blue-400">
                Our Story
              </span>
              <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#161616] dark:text-white">
                Why PDFNext was created
              </h2>
            </div>

            <div className="space-y-4 text-base sm:text-[17px] text-slate-600 dark:text-on-surface-variant leading-relaxed">
              <p>
                PDFNext started with a straightforward idea: working with PDF documents shouldn&apos;t be complicated.
              </p>
              <p>
                We wanted to create a practical document toolkit that makes everyday PDF tasks easier while putting user privacy and performance at the center of the experience.
              </p>
              <p>
                Developed by BarakWebsoft, PDFNext reflects our approach to building useful technology: understand real problems, keep the experience simple, and focus on software that people can rely on.
              </p>
            </div>
          </motion.div>
        </section>

        {/* 3. Founder Section â€“ Rakibul Ariyan */}
        <section className="w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-20">
          <FounderProfile founder={FOUNDER_PROFILE} />
        </section>

        {/* 4. BarakWebsoft Section */}
        <section className="w-full border-y border-slate-200/80 dark:border-white/[0.08] bg-white/60 dark:bg-surface-dim/40 py-14 sm:py-20">
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: "-60px" }}
            transition={{ duration: 0.4, ease: "easeOut" }}
            className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8"
          >
            <div className="rounded-2xl border border-slate-200/90 dark:border-white/[0.08] bg-white dark:bg-surface-container-lowest/90 p-6 sm:p-10 shadow-card-elevation dark:shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-8">
              <div className="space-y-4 max-w-2xl">
                <div className="inline-flex items-center gap-2 text-xs font-mono font-semibold uppercase tracking-wider text-[#2563EB] dark:text-blue-400">
                  <Building2 className="size-4" />
                  <span>Parent Organization</span>
                </div>
                <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#161616] dark:text-white">
                  Built by BarakWebsoft
                </h2>
                <div className="space-y-3 text-sm sm:text-base text-slate-600 dark:text-on-surface-variant leading-relaxed">
                  <p>
                    BarakWebsoft is a technology and digital development initiative founded by Rakibul Ariyan. It focuses on building websites, applications, digital platforms and practical software solutions.
                  </p>
                  <p>
                    From web experiences to independent digital products, our goal is to combine thoughtful design, reliable engineering and real-world usefulness. PDFNext is developed as an independent product within the BarakWebsoft ecosystem.
                  </p>
                </div>
              </div>

              <div className="shrink-0">
                <a
                  href={BARAKWEBSOFT_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-[#2563EB] hover:bg-blue-700 dark:bg-blue-600 dark:hover:bg-blue-500 text-white text-sm font-semibold shadow-glow-blue transition-all duration-200 hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:ring-offset-2 dark:focus-visible:ring-offset-[#090D16]"
                >
                  <span>Explore BarakWebsoft</span>
                  <ArrowUpRight className="size-4 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                </a>
              </div>
            </div>
          </motion.div>
        </section>

        {/* 5. Our Development Philosophy */}
        <section className="w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-20">
          <div className="flex flex-col gap-8 sm:gap-10">
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: "-60px" }}
              transition={{ duration: 0.35, ease: "easeOut" }}
              className="space-y-2 max-w-2xl"
            >
              <span className="text-xs font-mono font-semibold uppercase tracking-wider text-[#2563EB] dark:text-blue-400">
                How We Build
              </span>
              <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#161616] dark:text-white">
                Our Development Philosophy
              </h2>
            </motion.div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
              {DEVELOPMENT_PHILOSOPHY.map((pillar, index) => {
                const Icon = PHILOSOPHY_ICON_MAP[pillar.iconName];
                return (
                  <motion.div
                    key={pillar.id}
                    initial={{ opacity: 0, y: 14 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true, margin: "-50px" }}
                    transition={{
                      duration: 0.35,
                      delay: index * 0.07,
                      ease: "easeOut",
                    }}
                    className="rounded-2xl border border-slate-200/90 dark:border-white/[0.08] bg-white dark:bg-surface-container-lowest/90 hover:border-[#2563EB]/40 dark:hover:border-blue-500/40 p-6 shadow-card-elevation hover:shadow-card-elevation-hover dark:shadow-sm transition-all duration-200 hover:-translate-y-0.5 flex flex-col gap-4"
                  >
                    <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-500/15 border border-blue-100 dark:border-blue-500/20 text-[#2563EB] dark:text-blue-400 flex items-center justify-center">
                      <Icon className="size-5" />
                    </div>
                    <div className="space-y-1.5">
                      <h3 className="text-base font-bold text-[#161616] dark:text-white">
                        {pillar.title}
                      </h3>
                      <p className="text-xs sm:text-sm text-slate-600 dark:text-on-surface-variant leading-relaxed">
                        {pillar.description}
                      </p>
                    </div>
                  </motion.div>
                );
              })}
            </div>
          </div>
        </section>

        {/* 6. Our Product Ecosystem */}
        <section className="w-full border-t border-slate-200/80 dark:border-white/[0.08] bg-white/60 dark:bg-surface-dim/40 py-14 sm:py-20">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col gap-8 sm:gap-10">
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: "-60px" }}
              transition={{ duration: 0.35, ease: "easeOut" }}
              className="flex flex-col sm:flex-row sm:items-end justify-between gap-4"
            >
              <div className="space-y-2 max-w-2xl">
                <span className="text-xs font-mono font-semibold uppercase tracking-wider text-[#2563EB] dark:text-blue-400">
                  BarakWebsoft Ecosystem
                </span>
                <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#161616] dark:text-white">
                  Our Product Ecosystem
                </h2>
                <p className="text-sm sm:text-base text-slate-600 dark:text-on-surface-variant leading-relaxed">
                  Selected products and web platforms developed under BarakWebsoft.
                </p>
              </div>
              <a
                href={BARAKWEBSOFT_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#2563EB] dark:text-blue-400 hover:underline shrink-0"
              >
                <span>Visit barakwebsoft.com</span>
                <ArrowUpRight className="size-4" />
              </a>
            </motion.div>

            <EcosystemShowcase projects={ECOSYSTEM_PROJECTS} />
          </div>
        </section>

        {/* 7. Closing Section */}
        <section className="w-full border-t border-slate-200/80 dark:border-white/[0.08] py-14 sm:py-20">
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: "-60px" }}
            transition={{ duration: 0.4, ease: "easeOut" }}
            className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 text-center flex flex-col items-center gap-5"
          >
            <h2 className="text-2xl sm:text-4xl font-bold tracking-tight text-[#161616] dark:text-white">
              Building Useful Technology, One Product at a Time.
            </h2>
            <p className="text-sm sm:text-base text-slate-600 dark:text-on-surface-variant leading-relaxed max-w-xl">
              We believe good software starts with understanding people and the problems they face. That belief continues to guide how we build and improve PDFNext.
            </p>
            <div className="flex flex-col sm:flex-row items-center gap-3 pt-2 w-full sm:w-auto">
              <Link
                href="/#tools-explorer"
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-[#2563EB] hover:bg-blue-700 dark:bg-blue-600 dark:hover:bg-blue-500 text-white text-sm font-semibold shadow-glow-blue transition-all duration-200 hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:ring-offset-2 dark:focus-visible:ring-offset-[#090D16]"
              >
                <span>Explore PDF Tools</span>
                <ArrowRight className="size-4" />
              </Link>
              <Link
                href="/contact"
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-surface-container-lowest hover:border-[#2563EB]/50 dark:hover:border-blue-500/40 text-sm font-semibold text-[#161616] dark:text-slate-100 hover:text-[#2563EB] dark:hover:text-blue-400 shadow-xs transition-all duration-200 hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:ring-offset-2 dark:focus-visible:ring-offset-[#090D16]"
              >
                <Mail className="size-4" />
                <span>Contact Us</span>
              </Link>
            </div>
          </motion.div>
        </section>
      </div>
    </MotionConfig>
  );
}
