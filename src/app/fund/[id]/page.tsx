import { notFound } from "next/navigation";
import { requireViewer, isGensec } from "@/lib/session";
import { PageTitle } from "@/components/page-title";
import { formatDateTime, formatRupees } from "@/lib/format";
import type { FundProposal, FundResult, FundRound } from "@/lib/types";
import { Ballot } from "./ballot";

export default async function FundRoundPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { supabase, user, profile } = await requireViewer();
  const { data: r } = await supabase.from("fund_rounds").select("*").eq("id", id).maybeSingle();
  if (!r) notFound();
  const round = r as FundRound;
  const now = Date.now();
  const phase = now < +new Date(round.voting_opens_at) ? "proposals" : now < +new Date(round.voting_closes_at) ? "voting" : "closed";

  const [{ data: proposals }, { data: ballot }] = await Promise.all([
    supabase.from("fund_proposals").select("*").eq("round_id", id).eq("approved_for_ballot", true).order("cost"),
    supabase.from("fund_ballots").select("rankings, submitted_at").eq("round_id", id).eq("user_id", user.id).maybeSingle(),
  ]);
  let results: FundResult[] | null = null;
  let turnout: { ballots: number; registered: number; turnout_pct: number | null } | null = null;
  if (phase === "closed" || isGensec(profile.role)) {
    const [{ data: res }, { data: t }] = await Promise.all([
      supabase.rpc("fund_results", { p_round_id: id }),
      supabase.rpc("fund_turnout", { p_round_id: id }),
    ]);
    results = res as FundResult[] | null;
    turnout = t;
  }

  return (
    <div className="mx-auto max-w-2xl space-y-8">
      <PageTitle title={round.name}>
        Budget <strong>{formatRupees(round.budget)}</strong>.{" "}
        {phase === "proposals" && <>Voting opens {formatDateTime(round.voting_opens_at)}.</>}
        {phase === "voting" && <>Voting closes {formatDateTime(round.voting_closes_at)}.</>}
        {phase === "closed" && <>Voting closed {formatDateTime(round.voting_closes_at)}.</>}
      </PageTitle>

      <section className="rounded-lg border border-neutral-200 p-4">
        <h2 className="font-semibold">Rules for every proposal</h2>
        <ul className="mt-1 list-disc pl-5">
          <li>One-time spend</li>
          <li>Benefits all students</li>
          <li>Delivered within 60 days of results</li>
        </ul>
        <p className="mt-2 text-sm text-neutral-700">
          Proposals are funded in order of total points. If a proposal no longer fits the money left, it is skipped and the next one is checked.
        </p>
      </section>

      {phase === "voting" && proposals?.length ? (
        <section>
          <h2 className="mb-2 text-xl font-semibold">Your ballot</h2>
          {ballot && <p className="mb-2 text-sm text-green-800">You voted on {formatDateTime(ballot.submitted_at)}. You can still change it.</p>}
          <Ballot roundId={id} proposals={(proposals ?? []) as FundProposal[]} initial={(ballot?.rankings as string[]) ?? null} />
        </section>
      ) : null}

      {phase !== "voting" && !results && (
        <section>
          <h2 className="mb-2 text-xl font-semibold">On the ballot</h2>
          <ul className="space-y-2">
            {((proposals ?? []) as FundProposal[]).map((p) => (
              <li key={p.id} className="rounded-md border border-neutral-200 p-3">
                <p className="font-semibold">{p.title} · {formatRupees(p.cost)}</p>
                <p className="whitespace-pre-wrap text-sm text-neutral-700">{p.description}</p>
              </li>
            ))}
            {!proposals?.length && <li className="text-neutral-700">Proposals are still being costed. Post an idea that needs money to get it considered.</li>}
          </ul>
        </section>
      )}

      {results && (
        <section>
          <h2 className="mb-1 text-xl font-semibold">{phase === "closed" ? "Results" : "Live count (GenSec only)"}</h2>
          {turnout && <p className="mb-3 text-neutral-700">Turnout: {turnout.ballots} ballots of {turnout.registered} registered students ({turnout.turnout_pct ?? 0}%).</p>}
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead className="border-b border-neutral-300 text-sm">
                <tr><th className="py-2">#</th><th>Proposal</th><th className="text-right">Cost</th><th className="text-right">Points</th><th className="text-right">Result</th></tr>
              </thead>
              <tbody>
                {results.map((x) => (
                  <tr key={x.proposal_id} className="border-b border-neutral-100">
                    <td className="py-2">{x.rank}</td>
                    <td>{x.title}</td>
                    <td className="text-right tabular-nums">{formatRupees(x.cost)}</td>
                    <td className="text-right tabular-nums">{x.points}</td>
                    <td className={`text-right font-semibold ${x.funded ? "text-green-800" : "text-neutral-600"}`}>{x.funded ? "✓ Funded" : "Not funded"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {results.length > 0 && <p className="mt-2 text-sm text-neutral-700">Left unspent: {formatRupees(results[results.length - 1].budget_left)}</p>}
        </section>
      )}
    </div>
  );
}
