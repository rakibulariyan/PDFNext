"use client";

import { useEffect, useRef } from "react";

const PARTICLES = [
  { left: "12%", top: "22%", size: 3, dur: "11s", delay: "0s" },
  { left: "24%", top: "74%", size: 2, dur: "14s", delay: "1.5s" },
  { left: "36%", top: "14%", size: 2, dur: "13s", delay: "3s" },
  { left: "58%", top: "82%", size: 3, dur: "12s", delay: "0.8s" },
  { left: "72%", top: "28%", size: 2, dur: "15s", delay: "2.2s" },
  { left: "84%", top: "64%", size: 3, dur: "10s", delay: "1.1s" },
  { left: "18%", top: "48%", size: 2, dur: "16s", delay: "4s" },
  { left: "66%", top: "12%", size: 2, dur: "12s", delay: "2.8s" },
  { left: "90%", top: "38%", size: 2, dur: "14s", delay: "0.4s" },
  { left: "44%", top: "90%", size: 2, dur: "13s", delay: "3.5s" },
];

export function AdminAuthBackdrop() {
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;

    const mqReduce = window.matchMedia("(prefers-reduced-motion: reduce)");
    const mqPointer = window.matchMedia("(pointer: fine)");
    if (mqReduce.matches || !mqPointer.matches) return;

    let rafId = 0;
    const handlePointerMove = (e: PointerEvent) => {
      if (rafId) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        const px = e.clientX / window.innerWidth;
        const py = e.clientY / window.innerHeight;
        el.style.setProperty("--mx", `${(px * 100).toFixed(2)}%`);
        el.style.setProperty("--my", `${(py * 100).toFixed(2)}%`);
        el.style.setProperty("--px", `${((px - 0.5) * 18).toFixed(2)}px`);
        el.style.setProperty("--py", `${((py - 0.5) * 14).toFixed(2)}px`);
      });
    };

    window.addEventListener("pointermove", handlePointerMove, { passive: true });
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      window.removeEventListener("pointermove", handlePointerMove);
    };
  }, []);

  return (
    <div
      ref={rootRef}
      aria-hidden="true"
      className="fixed inset-0 z-0 overflow-hidden pointer-events-none admin-auth-bg"
      style={
        {
          "--mx": "50%",
          "--my": "38%",
          "--px": "0px",
          "--py": "0px",
        } as React.CSSProperties
      }
    >
      {/* Subtle architectural grid */}
      <div className="absolute inset-0 admin-auth-grid opacity-80" />

      {/* Mouse-responsive ambient lighting (desktop fine pointer only) */}
      <div
        className="absolute inset-0 transition-opacity duration-500 hidden sm:block"
        style={{
          background:
            "radial-gradient(520px circle at var(--mx) var(--my), rgba(56, 189, 248, 0.085), transparent 60%)",
        }}
      />

      {/* Slowly drifting metallic blue / cyan orbs */}
      <div className="admin-orb-slow absolute -top-36 -left-24 h-[460px] w-[460px] rounded-full bg-blue-600/20 dark:bg-blue-600/24 blur-[110px]" />
      <div className="admin-orb-slow-alt absolute top-1/4 -right-28 h-[420px] w-[420px] rounded-full bg-cyan-400/18 dark:bg-cyan-500/14 blur-[120px]" />
      <div className="admin-orb-slow absolute -bottom-40 left-1/3 h-[440px] w-[440px] rounded-full bg-indigo-500/15 dark:bg-indigo-600/20 blur-[125px]" />

      {/* Abstract frosted glass planes with restrained parallax */}
      <div
        className="admin-parallax-layer absolute -top-12 right-[10%] hidden lg:block h-56 w-56 rotate-12 rounded-3xl border border-white/40 dark:border-white/[0.06] bg-white/20 dark:bg-white/[0.02] backdrop-blur-md transition-transform duration-300 ease-out"
        style={{ transform: "translate3d(calc(var(--px) * -0.45), calc(var(--py) * -0.45), 0) rotate(14deg)" }}
      />
      <div
        className="admin-parallax-layer absolute bottom-[8%] left-[8%] hidden lg:block h-44 w-64 -rotate-6 rounded-3xl border border-white/40 dark:border-cyan-300/[0.06] bg-white/20 dark:bg-white/[0.02] backdrop-blur-md transition-transform duration-300 ease-out"
        style={{ transform: "translate3d(calc(var(--px) * 0.35), calc(var(--py) * 0.35), 0) rotate(-8deg)" }}
      />

      {/* Lightweight CSS floating particles */}
      {PARTICLES.map((p, idx) => (
        <span
          key={idx}
          className="admin-particle absolute rounded-full bg-sky-500/40 dark:bg-cyan-300/45"
          style={
            {
              left: p.left,
              top: p.top,
              width: `${p.size}px`,
              height: `${p.size}px`,
              "--dur": p.dur,
              "--delay": p.delay,
            } as React.CSSProperties
          }
        />
      ))}
    </div>
  );
}
