import Link from "next/link";
import { requireViewer } from "@/lib/session";
import { PageTitle } from "@/components/page-title";
import { Button } from "@/components/ui/button";
import { IdeaStatusBadge } from "@/components/status-badge";
import { formatRupees } from "@/lib/format";
import type { Idea } from "@/lib/types";
import { VoteButton } from "./vote-button";

export const metadata = { title: "Ideas" };

export default async function IdeasPage() {
  const { supabase, user } = await requireViewer();
  const [{ data: ideas }, { data: votes }, { data: setting }] = await Promise.all([
    supabase.from("ideas").select("*").order("status").order("vote_count", { ascending: false }).order("created_at", { ascending: false }).limit(200),
    supabase.from("idea_votes").select("idea_id").eq("user_id", user.id),
    supabase.from("settings").select("value").eq("key", "ideas_threshold").single(),
  ]);
  const threshold = Number(setting?.value ?? 22);
  const myVotes = new Set((votes ?? []).map((v) => v.idea_id));

  return (
    <div>
      <PageTitle title="Ideas lane">
        Not a complaint, a better way? Post it. At {threshold} votes the council must review it and post a decision within 30 days.
      </PageTitle>
      <Button asChild className="mb-6"><Link href="/ideas/new">Post an idea</Link></Button>
      <ul className="space-y-4">
        {((ideas ?? []) as Idea[]).map((i) => (
          <li key={i.id} className="rounded-lg border border-neutral-200 p-4">
            <div className="flex flex-wrap items-center gap-2">
              <IdeaStatusBadge status={i.status} />
              {i.needs_money && <span className="text-sm text-neutral-700">Needs about {formatRupees(i.estimated_cost)}</span>}
            </div>
            <Link href={`/ideas/${i.id}`} className="mt-2 block text-lg font-semibold hover:underline">{i.title}</Link>
            <p className="mt-1 line-clamp-2 text-neutral-700">{i.proposed_change}</p>
            <div className="mt-3">
              <VoteButton ideaId={i.id} voted={myVotes.has(i.id)} votes={i.vote_count} threshold={threshold}
                open={i.status === "collecting" || i.status === "under_review"} />
            </div>
          </li>
        ))}
        {!ideas?.length && <li className="text-neutral-700">No ideas yet. Be the first.</li>}
      </ul>
    </div>
  );
}
