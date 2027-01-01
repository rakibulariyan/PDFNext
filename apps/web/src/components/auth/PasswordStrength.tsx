"use client";

import { Check } from "lucide-react";
import { cn } from "@/lib/utils";

export function evaluatePassword(password: string) {
  const checks = {
    length: password.length >= 8,
    lower: /[a-z]/.test(password),
    upper: /[A-Z]/.test(password),
    number: /\d/.test(password),
    symbol: /[^A-Za-z0-9]/.test(password),
  };
  const score =
    (checks.length ? 1 : 0) +
    (checks.lower ? 1 : 0) +
    (checks.upper ? 1 : 0) +
    (checks.number ? 1 : 0) +
    (checks.symbol ? 1 : 0);

  let label = "Weak";
  let barColor = "bg-rose-500";
  let textColor = "text-rose-600 dark:text-rose-400";

  if (score >= 5) {
    label = "Strong";
    barColor = "bg-emerald-500";
    textColor = "text-emerald-600 dark:text-emerald-400";
  } else if (score >= 4) {
    label = "Good";
    barColor = "bg-blue-500";
    textColor = "text-blue-600 dark:text-blue-400";
  } else if (score >= 3) {
    label = "Fair";
    barColor = "bg-amber-500";
    textColor = "text-amber-600 dark:text-amber-400";
  }

  return { checks, score, label, barColor, textColor };
}

export function PasswordStrength({ password }: { password: string }) {
  if (!password) return null;
  const { checks, score, label, barColor, textColor } = evaluatePassword(password);
  const segments = [1, 2, 3, 4];
  const activeCount = Math.min(4, Math.max(1, Math.ceil((score / 5) * 4)));

  return (
    <div className="space-y-2 pt-1" aria-live="polite">
      <div className="flex items-center justify-between text-[11px]">
        <span className="text-muted-foreground">Password strength</span>
        <span className={cn("font-medium", textColor)}>{label}</span>
      </div>
      <div className="grid grid-cols-4 gap-1.5">
        {segments.map((seg) => (
          <div
            key={seg}
            className={cn(
              "h-1.5 rounded-full transition-colors duration-200",
              seg <= activeCount ? barColor : "bg-muted"
            )}
          />
        ))}
      </div>
      <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
        <span className={cn("flex items-center gap-1", checks.length && "text-emerald-600 dark:text-emerald-400")}>
          <Check className="size-3 shrink-0" />
          8+ characters
        </span>
        <span className={cn("flex items-center gap-1", checks.upper && "text-emerald-600 dark:text-emerald-400")}>
          <Check className="size-3 shrink-0" />
          Uppercase letter
        </span>
        <span className={cn("flex items-center gap-1", checks.lower && "text-emerald-600 dark:text-emerald-400")}>
          <Check className="size-3 shrink-0" />
          Lowercase letter
        </span>
        <span className={cn("flex items-center gap-1", checks.number && "text-emerald-600 dark:text-emerald-400")}>
          <Check className="size-3 shrink-0" />
          One number
        </span>
      </div>
    </div>
  );
}
