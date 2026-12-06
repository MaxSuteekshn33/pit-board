import { requireRole, isGensec, isStaff } from "@/lib/session";
import { PageTitle } from "@/components/page-title";
import { IssueCard } from "@/components/issue-card";
import { IssueActions } from "@/components/issue-actions";
import type { PublicIssue } from "@/lib/types";

export const metadata = { title: "My queue" };

export default async function OwnerPage({ searchParams }: { searchParams: Promise<{ all?: string }> }) {
  const { supabase, user, profile } = await requireRole(isStaff);
  const { all } = await searchParams;
  const showAll = all === "1" && isGensec(profile.role);

  let q = supabase
    .from("public_issues")
    .select("*")
    .in("status", ["open", "in_progress", "reopened", "resolved_pending_confirmation"])
    .order("due_at")
    .limit(200);
  if (!showAll) q = q.or(`owner_id.eq.${user.id},category_owner_id.eq.${user.id},admin_counterpart_id.eq.${user.id}`);
  const { data } = await q;
  const issues = (data ?? []) as PublicIssue[];
  const working = issues.filter((i) => i.status !== "resolved_pending_confirmation");
  const waiting = issues.filter((i) => i.status === "resolved_pending_confirmation");
  const overdue = working.filter((i) => i.is_overdue).length;

  return (
    <div className="space-y-8">
      <PageTitle title={showAll ? "All open issues" : "My queue"}>
        {working.length} to work on, sorted by time left.{" "}
        {overdue > 0 && <strong className="text-red-700">{overdue} overdue.</strong>}
        {isGensec(profile.role) && (
          <a className="ml-2 underline" href={showAll ? "/owner" : "/owner?all=1"}>{showAll ? "Show only mine" : "Show everyone's"}</a>
        )}
      </PageTitle>

      <ul className="space-y-3">
        {working.map((i) => {
          const canOwn = isGensec(profile.role) || i.owner_id === user.id || i.category_owner_id === user.id;
          return (
            <IssueCard key={i.id} issue={i}>
              <div className="mt-3">
                <IssueActions issueId={i.id} issueRef={i.ref} status={i.status} canOwn={canOwn}
                  isCounterpart={i.admin_counterpart_id === user.id} isReporter={i.is_mine} compact />
              </div>
            </IssueCard>
          );
        })}
        {working.length === 0 && <li className="text-neutral-700">Nothing assigned to you right now.</li>}
      </ul>

      {waiting.length > 0 && (
        <section>
          <h2 className="mb-3 text-lg font-semibold">Waiting for the student to confirm ({waiting.length})</h2>
          <ul className="space-y-3">{waiting.map((i) => <IssueCard key={i.id} issue={i} />)}</ul>
        </section>
      )}
    </div>
  );
}
