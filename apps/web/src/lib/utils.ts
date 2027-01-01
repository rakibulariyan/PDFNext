import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatBytes(bytes: number, decimals = 1): string {
  if (bytes === 0) return "0 B";
  const k = 1024;
  const dm = decimals < 0 ? 0 : decimals;
  const sizes = ["B", "KB", "MB", "GB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(dm))} ${sizes[i]}`;
}

export function formatCurrency(
  amountMinor: number,
  currency = "INR",
  locale = "en-IN",
  options?: { showDecimals?: boolean }
): string {
  const major = amountMinor / 100;
  const isWhole = Math.abs(major % 1) < 1e-9;
  const fractionDigits = options?.showDecimals === false || (options?.showDecimals === undefined && isWhole) ? 0 : 2;
  try {
    return new Intl.NumberFormat(locale, {
      style: "currency",
      currency: currency.toUpperCase(),
      minimumFractionDigits: fractionDigits,
      maximumFractionDigits: fractionDigits,
    }).format(major);
  } catch {
    return `${currency.toUpperCase()} ${major.toFixed(fractionDigits)}`;
  }
}
