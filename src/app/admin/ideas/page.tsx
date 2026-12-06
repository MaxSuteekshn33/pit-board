import Link from "next/link";
import { requireRole, isGensec } from "@/lib/session";
import { PageTitle } from "@/components/page-title";
import { IdeaStatusBadge } from "@/components/status-badge";
import { formatDate, formatRupees } from "@/lib/format";
import type { Idea } from "@/lib/types";

export const metadata = { title: "Ideas queue" };

export default async function AdminIdeas() {
  const { supabase } = await requireRole(isGensec);
  const [{ data: review }, { data: accepted }] = await Promise.all([
    supabase.from("ideas").select("*").eq("status", "under_review").order("decision_due_at"),
    supabase.from("ideas").select("*").in("status", ["accepted", "in_progress"]).order("decided_at", { ascending: false }),
  ]);
  const now = Date.now();
  const Item = ({ i }: { i: Idea }) => {
    const late = i.decision_due_at && +new Date(i.decision_due_at) < now && i.status === "under_review";
    return (
      <li className={`rounded-lg border p-4 ${late ? "border-red-400 border-l-4" : "border-neutral-200"}`}>
        <div className="flex flex-wrap items-center gap-2">
          <IdeaStatusBadge status={i.status} />
          <span className="text-sm">{i.vote_count} votes</span>
          {i.needs_money && <span className="text-sm">{formatRupees(i.estimated_cost)}</span>}
          {i.decision_due_at && i.status === "under_review" && (
            <span className={`text-sm ${late ? "font-bold text-red-700" : ""}`}>{late ? "Decision overdue since" : "Decide by"} {formatDate(i.decision_due_at)}</span>
          )}
        </div>
        <Link href={`/ideas/${i.id}`} className="mt-1 block text-lg font-semibold underline">{i.title}</Link>
        <p className="text-neutral-700">{i.proposed_change}</p>
      </li>
    );
  };
  return (
    <div className="space-y-8">
      <PageTitle title="Ideas review queue">Ideas that reached the vote threshold. Open one to post a decision or send it to the Campus Fund.</PageTitle>
      <section>
        <h2 className="mb-3 text-lg font-semibold">Awaiting a decision ({review?.length ?? 0})</h2>
        <ul className="space-y-3">{((review ?? []) as Idea[]).map((i) => <Item key={i.id} i={i} />)}</ul>
        {!review?.length && <p className="text-neutral-700">Nothing waiting.</p>}
      </section>
      <section>
        <h2 className="mb-3 text-lg font-semibold">Accepted, not done yet</h2>
        <ul className="space-y-3">{((accepted ?? []) as Idea[]).map((i) => <Item key={i.id} i={i} />)}</ul>
      </section>
    </div>
  );
}
