import { AlertTriangle, CheckCircle2, CircleDot, Clock, Hourglass, RotateCcw, XCircle } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { ESCALATION_LABEL, IDEA_STATUS_LABEL, SEVERITY_SHORT, STATUS_LABEL } from "@/lib/format";
import type { IdeaStatus, IssueStatus, Severity } from "@/lib/types";

// Colour is never the only signal: every badge carries an icon and a word.
export function StatusBadge({ status, mine = false }: { status: IssueStatus; mine?: boolean }) {
  switch (status) {
    case "open":
      return <Badge tone="grey"><CircleDot aria-hidden />{STATUS_LABEL.open}</Badge>;
    case "in_progress":
      return <Badge tone="blue"><Clock aria-hidden />{STATUS_LABEL.in_progress}</Badge>;
    case "resolved_pending_confirmation":
      return <Badge tone="amber"><Hourglass aria-hidden />{mine ? "Awaiting your confirmation" : STATUS_LABEL.resolved_pending_confirmation}</Badge>;
    case "closed":
      return <Badge tone="green"><CheckCircle2 aria-hidden />{STATUS_LABEL.closed}</Badge>;
    case "reopened":
      return <Badge tone="grey"><RotateCcw aria-hidden />{STATUS_LABEL.reopened}</Badge>;
    case "declined":
      return <Badge tone="dark"><XCircle aria-hidden />{STATUS_LABEL.declined}</Badge>;
  }
}

export function OverdueBadge({ level }: { level: number }) {
  if (level < 1) return <Badge tone="red"><AlertTriangle aria-hidden />Overdue</Badge>;
  return <Badge tone="red"><AlertTriangle aria-hidden />{ESCALATION_LABEL[level]}</Badge>;
}

export function SeverityBadge({ severity }: { severity: Severity }) {
  return <Badge tone={severity === "urgent" ? "accent" : "grey"}>{SEVERITY_SHORT[severity]}</Badge>;
}

export function IdeaStatusBadge({ status }: { status: IdeaStatus }) {
  const tone = status === "declined" ? "dark" : status === "done" || status === "accepted" ? "green" : status === "under_review" ? "amber" : status === "in_progress" ? "blue" : "grey";
  return <Badge tone={tone}>{IDEA_STATUS_LABEL[status]}</Badge>;
}
