import Link from "next/link";
import { requireViewer } from "@/lib/session";
import { PageTitle } from "@/components/page-title";
import { IssueCard } from "@/components/issue-card";
import { IssueActions } from "@/components/issue-actions";
import { IdeaStatusBadge } from "@/components/status-badge";
import { formatDate } from "@/lib/format";
import type { Idea, PublicIssue } from "@/lib/types";

export const metadata = { title: "My stuff" };

export default async function MyPage() {
  const { supabase, user } = await requireViewer();
  const [{ data: issues }, { data: ideas }, { data: votes }, { data: ballots }] = await Promise.all([
    supabase.from("public_issues").select("*").eq("is_mine", true).order("created_at", { ascending: false }).limit(100),
    supabase.from("ideas").select("*").eq("author_id", user.id).order("created_at", { ascending: false }),
    supabase.from("idea_votes").select("created_at, ideas(id, title, status, vote_count)").eq("user_id", user.id).order("created_at", { ascending: false }),
    supabase.from("fund_ballots").select("submitted_at, fund_rounds(id, name)").eq("user_id", user.id),
  ]);
  const mine = (issues ?? []) as PublicIssue[];

  return (
    <div className="space-y-10">
      <PageTitle title="My stuff" />
      <section aria-labelledby="my-issues">
        <h2 id="my-issues" className="mb-3 text-lg font-semibold">My issues ({mine.length})</h2>
        {mine.length === 0 ? (
          <p className="text-neutral-700">You have not raised anything yet. <Link className="underline" href="/issues/new">Raise an issue</Link>.</p>
        ) : (
          <ul className="space-y-3">
            {mine.map((i) => (
              <IssueCard key={i.id} issue={i}>
                {i.status === "resolved_pending_confirmation" && (
                  <div className="mt-3">
                    <IssueActions issueId={i.id} issueRef={i.ref} status={i.status} canOwn={false} isCounterpart={false} isReporter compact />
                  </div>
                )}
              </IssueCard>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="my-ideas">
        <h2 id="my-ideas" className="mb-3 text-lg font-semibold">My ideas</h2>
        {(ideas ?? []).length === 0 ? <p className="text-neutral-700">No ideas yet. <Link className="underline" href="/ideas/new">Post one</Link>.</p> : (
          <ul className="space-y-2">
            {(ideas as Idea[]).map((d) => (
              <li key={d.id} className="flex flex-wrap items-center gap-2">
                <Link href={`/ideas/${d.id}`} className="font-medium underline">{d.title}</Link>
                <IdeaStatusBadge status={d.status} /> <span className="text-sm text-neutral-700">{d.vote_count} votes</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="my-votes">
        <h2 id="my-votes" className="mb-3 text-lg font-semibold">My votes</h2>
        <ul className="space-y-2">
          {((votes ?? []) as unknown as { created_at: string; ideas: Idea | null }[]).map((v) => v.ideas && (
            <li key={v.ideas.id} className="flex flex-wrap items-center gap-2">
              <Link href={`/ideas/${v.ideas.id}`} className="underline">{v.ideas.title}</Link>
              <IdeaStatusBadge status={v.ideas.status} />
            </li>
          ))}
          {((ballots ?? []) as unknown as { submitted_at: string; fund_rounds: { id: string; name: string } | null }[]).map((b) => b.fund_rounds && (
            <li key={b.fund_rounds.id}>
              Ballot for <Link href={`/fund/${b.fund_rounds.id}`} className="underline">{b.fund_rounds.name}</Link>, submitted {formatDate(b.submitted_at)}
            </li>
          ))}
          {!votes?.length && !ballots?.length && <li className="text-neutral-700">No votes yet.</li>}
        </ul>
      </section>
    </div>
  );
}
