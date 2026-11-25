"use client";

import { Toaster } from "sonner";
import { useTheme } from "@/components/theme/ThemeProvider";

export function ThemeToaster() {
  const { theme } = useTheme();

  return (
    <Toaster
      theme={theme}
      position="bottom-right"
      richColors
      closeButton
      toastOptions={{
        classNames: {
          toast:
            "font-sans rounded-xl border border-slate-200 dark:border-white/10 shadow-lg",
          title: "text-xs font-semibold",
          description: "text-xs",
        },
      }}
    />
  );
}
