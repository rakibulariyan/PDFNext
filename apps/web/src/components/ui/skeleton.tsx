import { cn } from "@/lib/utils";

export function Skeleton({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        "animate-pulse motion-reduce:animate-none rounded-xl bg-slate-200/70 dark:bg-slate-700/40",
        className
      )}
      {...props}
    />
  );
}
