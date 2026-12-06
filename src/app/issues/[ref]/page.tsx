import { notFound } from "next/navigation";
import { MapPin } from "lucide-react";
import { requireViewer, isGensec } from "@/lib/session";
import { signedPhotoUrl } from "@/lib/data";
import { formatDateTime, SEVERITY_LABEL } from "@/lib/format";
import { OverdueBadge, SeverityBadge, StatusBadge } from "@/components/status-badge";
import { Countdown } from "@/components/countdown";
import { IssueActions } from "@/components/issue-actions";
import { SupportButton } from "./support-button";
import type { IssueEvent, PublicIssue } from "@/lib/types";

const EVENT_LABEL: Record<string, string> = {
  created: "Raised",
  assigned: "Assigned",
  status_change: "Update",
  comment: "Comment",
  escalated: "Escalated",
  reopened: "Reopened",
  confirmed: "Confirmed fixed",
  auto_closed: "Auto-closed",
  declined: "Declined",
};

export async function generateMetadata({ params }: { params: Promise<{ ref: string }> }) {
  return { title: (await params).ref };
}

export default async function IssuePage({
  params,
  searchParams,
}: {
  params: Promise<{ ref: string }>;
  searchParams: Promise<{ confirm?: string; new?: string }>;
}) {
  const { ref } = await params;
  const sp = await searchParams;
  const { supabase, user, profile } = await requireViewer();

  const { data } = await supabase.from("public_issues").select("*").eq("ref", ref.toUpperCase()).maybeSingle();
  if (!data) notFound();
  const issue = data as PublicIssue;

  const [{ data: events }, photo, { data: supported }] = await Promise.all([
    supabase.from("public_issue_events").select("*").eq("issue_id", issue.id).order("created_at").order("id"),
    signedPhotoUrl(supabase, issue.photo_url),
    supabase.from("issue_supports").select("issue_id").eq("issue_id", issue.id).eq("user_id", user.id).maybeSingle(),
  ]);

  const canOwn = isGensec(profile.role) || user.id === issue.owner_id || user.id === issue.category_owner_id;
  const isCounterpart = user.id === issue.admin_counterpart_id;
  const active = ["open", "in_progress", "reopened"].includes(issue.status);

  return (
    <article className="mx-auto max-w-2xl space-y-6">
      {sp.new && (
        <p role="status" className="rounded-md border border-green-300 bg-green-50 px-3 py-2 font-medium text-green-900">
          Raised as {issue.ref}. {issue.owner_name ?? "The GenSec"} has been notified. We will email you when it is fixed.
        </p>
      )}

      <header className="space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-mono text-neutral-600">{issue.ref}</span>
          <StatusBadge status={issue.status} mine={issue.is_mine} />
          {issue.is_overdue && <OverdueBadge level={issue.escalation_level} />}
          <SeverityBadge severity={issue.severity} />
        </div>
        <h1 className="text-2xl font-bold leading-tight">{issue.title}</h1>
        <p className="flex flex-wrap gap-x-4 text-neutral-700">
          <span>{issue.category_name}</span>
          {issue.location_name && <span className="inline-flex items-center gap-1"><MapPin className="size-4" aria-hidden />{issue.location_name}</span>}
          <span>Raised by {issue.reporter_name ?? "a student"}{issue.is_anonymous && issue.reporter_id ? " (hidden from other students)" : ""}</span>
        </p>
      </header>

      <dl className="grid grid-cols-2 gap-3 rounded-lg border border-neutral-200 p-4 sm:grid-cols-4">
        <div><dt className="text-sm text-neutral-600">Owner</dt><dd className="font-semibold">{issue.owner_name ?? "Unassigned"}</dd></div>
        <div><dt className="text-sm text-neutral-600">Deadline</dt><dd className="font-semibold">{formatDateTime(issue.due_at)}</dd></div>
        <div><dt className="text-sm text-neutral-600">Time left</dt><dd className="font-semibold">{active ? <Countdown due={issue.due_at} /> : "—"}</dd></div>
        <div><dt className="text-sm text-neutral-600">Also affected</dt><dd className="font-semibold">{issue.support_count}</dd></div>
        {issue.severity === "policy" && issue.interim_due_at && (
          <div className="col-span-2"><dt className="text-sm text-neutral-600">Interim reply due</dt>
            <dd className={issue.interim_overdue ? "font-semibold text-red-700" : "font-semibold"}>
              {issue.interim_replied_at ? "Replied" : formatDateTime(issue.interim_due_at)}{issue.interim_overdue ? " · Interim reply overdue" : ""}
            </dd></div>
        )}
        <div className="col-span-2 sm:col-span-4"><dt className="text-sm text-neutral-600">Standard</dt><dd>{SEVERITY_LABEL[issue.severity]}</dd></div>
      </dl>

      {issue.description && <p className="whitespace-pre-wrap text-lg">{issue.description}</p>}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {photo && <img src={photo} alt={`Photo for ${issue.ref}`} className="max-h-96 rounded-lg border" />}

      {issue.status === "declined" && issue.decline_reason && (
        <div className="rounded-lg border border-neutral-700 p-4"><p className="font-semibold">Why we couldn&apos;t fix this</p><p>{issue.decline_reason}</p></div>
      )}
      {issue.resolution_note && issue.status !== "declined" && (
        <div className="rounded-lg border border-green-300 bg-green-50 p-4"><p className="font-semibold">What was done</p><p>{issue.resolution_note}</p></div>
      )}

      <IssueActions issueId={issue.id} issueRef={issue.ref} status={issue.status} canOwn={canOwn} isCounterpart={isCounterpart}
        isReporter={issue.is_mine} highlight={sp.confirm === "yes" ? "yes" : sp.confirm === "no" ? "no" : undefined} />

      {!issue.is_mine && active && <SupportButton issueId={issue.id} already={!!supported} />}

      <section aria-labelledby="timeline">
        <h2 id="timeline" className="mb-3 text-lg font-semibold">Timeline</h2>
        <ol className="space-y-3 border-l-2 border-neutral-200 pl-4">
          {((events ?? []) as IssueEvent[]).map((e) => (
            <li key={e.id} className="relative">
              <span aria-hidden className={`absolute -left-[1.4rem] top-1.5 size-3 rounded-full ${e.type === "escalated" ? "bg-red-600" : e.type === "confirmed" || e.type === "auto_closed" ? "bg-green-600" : "bg-neutral-400"}`} />
              <p className="text-sm text-neutral-600">{formatDateTime(e.created_at)} · {e.actor_name ?? "Pit Board"}</p>
              <p><span className="font-semibold">{EVENT_LABEL[e.type] ?? e.type}</span>{e.message ? `: ${e.message}` : ""}</p>
            </li>
          ))}
        </ol>
      </section>
    </article>
  );
}
