"use client";

import { useEffect, useRef } from "react";
import { cn } from "@/lib/utils";

interface AdminOtpInputProps {
  value: string;
  onChange: (value: string) => void;
  onComplete?: (code: string) => void;
  disabled?: boolean;
  hasError?: boolean;
  length?: number;
}

export function AdminOtpInput({
  value,
  onChange,
  onComplete,
  disabled = false,
  hasError = false,
  length = 6,
}: AdminOtpInputProps) {
  const refs = useRef<Array<HTMLInputElement | null>>([]);
  const digits = Array.from({ length }, (_, i) => value[i] ?? "");

  useEffect(() => {
    const first = refs.current[0];
    if (first && !disabled) {
      first.focus();
    }
  }, [disabled]);

  const commit = (next: string) => {
    const cleaned = next.replace(/\D/g, "").slice(0, length);
    onChange(cleaned);
    if (cleaned.length === length && onComplete) {
      onComplete(cleaned);
    }
  };

  const handleChange = (index: number, raw: string) => {
    const numeric = raw.replace(/\D/g, "");
    if (!numeric) {
      const next = digits.map((d, i) => (i === index ? "" : d)).join("");
      onChange(next);
      return;
    }

    if (numeric.length > 1) {
      const merged = (digits.slice(0, index).join("") + numeric).slice(0, length);
      commit(merged);
      const targetIndex = Math.min(merged.length, length - 1);
      refs.current[targetIndex]?.focus();
      return;
    }

    const chars = [...digits];
    chars[index] = numeric;
    const next = chars.join("");
    commit(next);

    if (index < length - 1) {
      refs.current[index + 1]?.focus();
    }
  };

  const handleKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Backspace") {
      if (!digits[index] && index > 0) {
        e.preventDefault();
        const chars = [...digits];
        chars[index - 1] = "";
        onChange(chars.join(""));
        refs.current[index - 1]?.focus();
      }
    } else if (e.key === "ArrowLeft" && index > 0) {
      e.preventDefault();
      refs.current[index - 1]?.focus();
    } else if (e.key === "ArrowRight" && index < length - 1) {
      e.preventDefault();
      refs.current[index + 1]?.focus();
    }
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    const pasted = e.clipboardData.getData("text").replace(/\D/g, "").slice(0, length);
    if (!pasted) return;
    e.preventDefault();
    commit(pasted);
    const targetIndex = Math.min(pasted.length, length - 1);
    refs.current[targetIndex]?.focus();
  };

  return (
    <div
      role="group"
      aria-label="Six-digit verification code"
      className={cn("grid grid-cols-6 gap-2 sm:gap-2.5", hasError && "admin-shake")}
    >
      {digits.map((digit, index) => (
        <input
          key={index}
          ref={(el) => {
            refs.current[index] = el;
          }}
          type="text"
          inputMode="numeric"
          pattern="[0-9]*"
          maxLength={index === 0 ? length : 1}
          autoComplete={index === 0 ? "one-time-code" : "off"}
          aria-label={`Digit ${index + 1} of ${length}`}
          value={digit}
          disabled={disabled}
          onChange={(e) => handleChange(index, e.target.value)}
          onKeyDown={(e) => handleKeyDown(index, e)}
          onPaste={handlePaste}
          onFocus={(e) => e.currentTarget.select()}
          className={cn(
            "h-12 sm:h-13 w-full rounded-xl text-center text-lg sm:text-xl font-semibold tabular-nums",
            "bg-white/80 dark:bg-[#070E1C]/80 text-[#0F172A] dark:text-[#F8FAFC]",
            "border border-slate-300/80 dark:border-slate-600/50 shadow-sm",
            "transition-all duration-150 outline-none",
            "focus:border-[#2563EB] dark:focus:border-[#38BDF8] focus:ring-2 focus:ring-[#2563EB]/25 dark:focus:ring-[#38BDF8]/25",
            "disabled:opacity-50 disabled:cursor-not-allowed",
            hasError && "border-red-500/80 dark:border-red-500/70 focus:border-red-500 focus:ring-red-500/20"
          )}
        />
      ))}
    </div>
  );
}
