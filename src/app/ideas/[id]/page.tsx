import { notFound } from "next/navigation";
import { requireViewer, isCouncil } from "@/lib/session";
import { IdeaStatusBadge } from "@/components/status-badge";
import { formatDate, formatRupees } from "@/lib/format";
import type { Idea } from "@/lib/types";
import { VoteButton } from "../vote-button";
import { CouncilPanel } from "./council-panel";

export default async function IdeaPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { supabase, user, profile } = await requireViewer();
  const { data } = await supabase.from("ideas").select("*").eq("id", id).maybeSingle();
  if (!data) notFound();
  const idea = data as Idea;
  const [{ data: author }, { data: vote }, { data: setting }, { data: rounds }] = await Promise.all([
    supabase.from("people").select("full_name").eq("id", idea.author_id).maybeSingle(),
    supabase.from("idea_votes").select("idea_id").eq("idea_id", id).eq("user_id", user.id).maybeSingle(),
    supabase.from("settings").select("value").eq("key", "ideas_threshold").single(),
    supabase.from("fund_rounds").select("id, name").eq("status", "active").gt("voting_opens_at", new Date().toISOString()),
  ]);

  return (
    <article className="mx-auto max-w-2xl space-y-6">
      <header>
        <IdeaStatusBadge status={idea.status} />
        <h1 className="mt-2 text-2xl font-bold">{idea.title}</h1>
        <p className="text-neutral-700">Posted by {author?.full_name ?? "a student"} on {formatDate(idea.created_at)}</p>
      </header>
      <section><h2 className="font-semibold">The problem</h2><p className="whitespace-pre-wrap">{idea.problem}</p></section>
      <section><h2 className="font-semibold">What should change</h2><p className="whitespace-pre-wrap">{idea.proposed_change}</p></section>
      <section><h2 className="font-semibold">Who benefits</h2><p className="whitespace-pre-wrap">{idea.who_benefits}</p></section>
      {idea.needs_money && <p><strong>Rough cost:</strong> {formatRupees(idea.estimated_cost)}</p>}

      <VoteButton ideaId={idea.id} voted={!!vote} votes={idea.vote_count} threshold={Number(setting?.value ?? 22)}
        open={idea.status === "collecting" || idea.status === "under_review"} />

      {idea.status === "under_review" && idea.decision_due_at && (
        <p className="rounded-md border border-amber-300 bg-amber-50 p-3">
          Under council review. Decision due by <strong>{formatDate(idea.decision_due_at)}</strong>.
        </p>
      )}
      {idea.decision_note && (
        <section className="rounded-md border border-neutral-300 p-3">
          <h2 className="font-semibold">Council decision ({formatDate(idea.decided_at)})</h2>
          <p className="whitespace-pre-wrap">{idea.decision_note}</p>
        </section>
      )}

      {isCouncil(profile.role) && (
        <CouncilPanel ideaId={idea.id} canSendToFund={idea.needs_money && !!idea.estimated_cost} rounds={rounds ?? []} />
      )}
    </article>
  );
}
