"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { supportIssue } from "../actions";

export function SupportButton({ issueId, already }: { issueId: string; already: boolean }) {
  const [msg, setMsg] = useState<string | null>(already ? "You have added a +1." : null);
  const [pending, start] = useTransition();
  if (msg) return <p role="status" className="font-medium">{msg}</p>;
  return (
    <Button variant="outline" disabled={pending} onClick={() => start(async () => setMsg((await supportIssue(issueId))?.message ?? "Added."))}>
      +1, this affects me too
    </Button>
  );
}
