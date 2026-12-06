import type { IdeaStatus, IssueStatus, Role, Severity } from "./types";

const TZ = "Asia/Kolkata";

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return "";
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: TZ, weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit",
  }).format(new Date(iso));
}

export function formatDate(iso: string | null | undefined): string {
  if (!iso) return "";
  return new Intl.DateTimeFormat("en-IN", { timeZone: TZ, day: "numeric", month: "short", year: "numeric" }).format(new Date(iso));
}

export function formatRupees(n: number | string | null | undefined): string {
  if (n === null || n === undefined || n === "") return "";
  return "Rs " + new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 }).format(Number(n));
}

/** "4h 20m", "2d 3h" */
export function formatDuration(ms: number): string {
  const mins = Math.max(0, Math.round(Math.abs(ms) / 60000));
  const d = Math.floor(mins / 1440);
  const h = Math.floor((mins % 1440) / 60);
  const m = mins % 60;
  if (d > 0) return `${d}d ${h}h`;
  if (h > 0) return `${h}h ${m}m`;
  return `${m}m`;
}

export function timeLeftLabel(dueIso: string, now = Date.now()): { label: string; overdue: boolean } {
  const diff = new Date(dueIso).getTime() - now;
  return diff >= 0
    ? { label: `${formatDuration(diff)} left`, overdue: false }
    : { label: `Overdue by ${formatDuration(diff)}`, overdue: true };
}

export const SLA_HOURS: Record<Severity, number> = { urgent: 24, routine: 72, policy: 14 * 24 };

/** Mirrors public.sla_interval() in the database. */
export function dueAtFor(severity: Severity, from = new Date()): Date {
  return new Date(from.getTime() + SLA_HOURS[severity] * 3600 * 1000);
}

export const SEVERITY_LABEL: Record<Severity, string> = {
  urgent: "Urgent: water, power, safety (24 hours)",
  routine: "Routine: maintenance (72 hours)",
  policy: "Policy: needs an admin decision (14 days, interim reply in 5)",
};
export const SEVERITY_SHORT: Record<Severity, string> = { urgent: "Urgent", routine: "Routine", policy: "Policy" };

export const STATUS_LABEL: Record<IssueStatus, string> = {
  open: "Open",
  in_progress: "In progress",
  resolved_pending_confirmation: "Awaiting confirmation",
  closed: "Closed",
  reopened: "Reopened",
  declined: "Declined",
};

export const IDEA_STATUS_LABEL: Record<IdeaStatus, string> = {
  collecting: "Collecting votes",
  under_review: "Under council review",
  accepted: "Accepted",
  in_progress: "In progress",
  done: "Done",
  declined: "Declined",
};

export const ROLE_LABEL: Record<Role, string> = {
  student: "Student",
  owner: "Owner (council)",
  admin_counterpart: "Admin counterpart (staff)",
  gensec: "GenSec",
  superadmin: "Superadmin",
};

export const ESCALATION_LABEL = ["", "Overdue", "Escalated to Assistant Registrar", "Escalated to Head of Campus"];

export const HOSTELS = ["C wing", "W wing", "Girls' hostel", "Day scholar"] as const;
export const BATCHES = ["2025-27", "2026-28"] as const;
