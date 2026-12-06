import Link from "next/link";
import { requireRole, isGensec } from "@/lib/session";
import { PageTitle } from "@/components/page-title";
import { ActionForm } from "@/components/submit-form";
import { Button } from "@/components/ui/button";
import { Input, Textarea } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { formatDateTime, formatRupees } from "@/lib/format";
import type { FundProposal, FundRound } from "@/lib/types";
import { addProposal, announceRound, createRound, updateProposal } from "../actions";

export const metadata = { title: "Campus Fund admin" };

export default async function AdminFund() {
  const { supabase } = await requireRole(isGensec);
  const [{ data: rounds }, { data: props }, { data: people }] = await Promise.all([
    supabase.from("fund_rounds").select("*").order("voting_opens_at", { ascending: false }),
    supabase.from("fund_proposals").select("*").order("created_at"),
    supabase.from("people").select("id, full_name"),
  ]);
  const names = new Map((people ?? []).map((p) => [p.id, p.full_name]));
  const now = Date.now();

  return (
    <div className="space-y-8">
      <PageTitle title="Campus Fund rounds">Proposals must be costed (verified by a council member) and approved before voting opens. The ballot is locked once voting starts.</PageTitle>

      {((rounds ?? []) as FundRound[]).map((r) => {
        const phase = now < +new Date(r.voting_opens_at) ? "Taking proposals" : now < +new Date(r.voting_closes_at) ? "Voting open" : "Closed";
        const list = ((props ?? []) as FundProposal[]).filter((p) => p.round_id === r.id);
        const editable = phase === "Taking proposals";
        return (
          <section key={r.id} className="space-y-4 rounded-lg border border-neutral-200 p-4">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-xl font-semibold"><Link href={`/fund/${r.id}`} className="underline">{r.name}</Link></h2>
              <Badge tone={phase === "Voting open" ? "blue" : phase === "Closed" ? "green" : "grey"}>{phase}</Badge>
              {r.status === "published" && <Badge tone="green">Results published</Badge>}
            </div>
            <p className="text-sm text-neutral-700">
              Budget {formatRupees(r.budget)} · voting {formatDateTime(r.voting_opens_at)} to {formatDateTime(r.voting_closes_at)}
            </p>

            <ul className="space-y-2">
              {list.map((p) => (
                <li key={p.id} className="rounded-md border border-neutral-200 p-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold">{p.title}</span>
                    <span>{formatRupees(p.cost)}</span>
                    {p.cost_verified_by ? <Badge tone="green">Cost verified by {names.get(p.cost_verified_by) ?? "council"}</Badge> : <Badge tone="amber">Cost not verified</Badge>}
                    {p.approved_for_ballot ? <Badge tone="blue">On ballot</Badge> : <Badge>Not on ballot</Badge>}
                    {p.idea_id && <Link href={`/ideas/${p.idea_id}`} className="text-sm underline">from idea</Link>}
                  </div>
                  {editable && (
                    <div className="mt-2 flex flex-wrap gap-2">
                      <ActionForm action={updateProposal} className="flex flex-wrap items-center gap-2">
                        <input type="hidden" name="id" value={p.id} /><input type="hidden" name="op" value="verify" />
                        <Input name="cost" type="number" min={1} defaultValue={p.cost} className="w-36" aria-label="Verified cost" />
                        <Button size="sm" variant="outline">Verify cost</Button>
                      </ActionForm>
                      <ActionForm action={updateProposal}>
                        <input type="hidden" name="id" value={p.id} /><input type="hidden" name="op" value={p.approved_for_ballot ? "unapprove" : "approve"} />
                        <Button size="sm" variant={p.approved_for_ballot ? "ghost" : "dark"}>{p.approved_for_ballot ? "Remove from ballot" : "Approve for ballot"}</Button>
                      </ActionForm>
                    </div>
                  )}
                </li>
              ))}
              {!list.length && <li className="text-neutral-700">No proposals yet. Add one below or send a costed idea here from its page.</li>}
            </ul>

            {editable && (
              <details>
                <summary className="cursor-pointer font-medium underline">Add a proposal</summary>
                <ActionForm action={addProposal} className="mt-2 grid gap-2 sm:grid-cols-2">
                  <input type="hidden" name="round_id" value={r.id} />
                  <label className="text-sm font-semibold">Title<Input name="title" required minLength={4} /></label>
                  <label className="text-sm font-semibold">Cost (Rs)<Input name="cost" type="number" min={1} required /></label>
                  <label className="text-sm font-semibold sm:col-span-2">Description<Textarea name="description" /></label>
                  <Button className="sm:col-span-2 sm:w-40">Add</Button>
                </ActionForm>
              </details>
            )}

            <div className="flex flex-wrap gap-2 border-t border-neutral-200 pt-3">
              {phase === "Voting open" && (
                <ActionForm action={announceRound}><input type="hidden" name="round_id" value={r.id} /><input type="hidden" name="kind" value="voting_open" /><Button variant="dark">Announce: voting is open</Button></ActionForm>
              )}
              {phase === "Closed" && r.status !== "published" && (
                <ActionForm action={announceRound}><input type="hidden" name="round_id" value={r.id} /><input type="hidden" name="kind" value="results" /><Button>Publish and announce results</Button></ActionForm>
              )}
            </div>
          </section>
        );
      })}

      <section className="rounded-lg border border-dashed border-neutral-400 p-4">
        <h2 className="mb-3 text-lg font-semibold">Create a round</h2>
        <ActionForm action={createRound} className="grid gap-3 sm:grid-cols-2">
          <label className="text-sm font-semibold">Name<Input name="name" defaultValue="Campus Fund - Term 2" required /></label>
          <label className="text-sm font-semibold">Budget (Rs)<Input name="budget" type="number" min={1} defaultValue={100000} required /></label>
          <label className="text-sm font-semibold">Proposals open (IST)<Input name="proposals_open_at" type="datetime-local" required /></label>
          <label className="text-sm font-semibold">Voting opens (IST)<Input name="voting_opens_at" type="datetime-local" required /></label>
          <label className="text-sm font-semibold">Voting closes (IST)<Input name="voting_closes_at" type="datetime-local" required /></label>
          <Button className="self-end">Create round</Button>
        </ActionForm>
      </section>
    </div>
  );
}
