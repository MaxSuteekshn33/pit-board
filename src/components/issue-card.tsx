import Link from "next/link";
import { MapPin } from "lucide-react";
import { OverdueBadge, SeverityBadge, StatusBadge } from "@/components/status-badge";
import { Countdown } from "@/components/countdown";
import type { PublicIssue } from "@/lib/types";
import { cn } from "@/lib/utils";

const ACTIVE = ["open", "in_progress", "reopened"];

export function IssueCard({ issue, children }: { issue: PublicIssue; children?: React.ReactNode }) {
  const active = ACTIVE.includes(issue.status);
  return (
    <li className={cn("rounded-lg border bg-white p-4", issue.is_overdue ? "border-red-400 border-l-4" : "border-neutral-200")}>
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="font-mono text-neutral-600">{issue.ref}</span>
        <StatusBadge status={issue.status} mine={issue.is_mine} />
        {issue.is_overdue && <OverdueBadge level={issue.escalation_level} />}
        {issue.interim_overdue && <span className="text-xs font-semibold text-red-700">Interim reply overdue</span>}
        <SeverityBadge severity={issue.severity} />
      </div>
      <Link href={`/issues/${issue.ref}`} className="mt-2 block text-lg font-semibold leading-snug hover:text-accent-dark hover:underline">
        {issue.title}
      </Link>
      <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm text-neutral-700">
        <span>{issue.category_name}</span>
        {issue.location_name && (
          <span className="inline-flex items-center gap-1"><MapPin className="size-3.5" aria-hidden />{issue.location_name}</span>
        )}
        <span>Owner: {issue.owner_name ?? "Unassigned"}</span>
        {active && <Countdown due={issue.due_at} />}
        {issue.support_count > 0 && <span>+{issue.support_count} also affected</span>}
      </div>
      {children}
    </li>
  );
}
