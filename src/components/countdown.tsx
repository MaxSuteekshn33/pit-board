"use client";
import { useEffect, useState } from "react";
import { timeLeftLabel } from "@/lib/format";
import { cn } from "@/lib/utils";

export function Countdown({ due, className }: { due: string; className?: string }) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    setNow(Date.now());
    const t = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(t);
  }, []);
  if (now === null) return <span className={className}>&nbsp;</span>;
  const { label, overdue } = timeLeftLabel(due, now);
  return <span className={cn(overdue ? "font-semibold text-red-700" : "text-neutral-700", className)}>{label}</span>;
}
