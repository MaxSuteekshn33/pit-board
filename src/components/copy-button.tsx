"use client";

import { useState } from "react";
import { Button, type ButtonProps } from "@/components/ui/button";

export function CopyButton({ text, label = "Copy as text", ...props }: { text: string; label?: string } & ButtonProps) {
  const [done, setDone] = useState(false);
  return (
    <Button type="button" variant="outline" {...props}
      onClick={async () => { await navigator.clipboard.writeText(text); setDone(true); setTimeout(() => setDone(false), 2000); }}>
      <span aria-live="polite">{done ? "Copied ✓" : label}</span>
    </Button>
  );
}

export function DownloadButton({ content, filename, mime = "text/csv", label }: { content: string; filename: string; mime?: string; label: string }) {
  return (
    <Button type="button" variant="outline" onClick={() => {
      const url = URL.createObjectURL(new Blob([content], { type: `${mime};charset=utf-8` }));
      const a = Object.assign(document.createElement("a"), { href: url, download: filename });
      a.click();
      URL.revokeObjectURL(url);
    }}>{label}</Button>
  );
}
