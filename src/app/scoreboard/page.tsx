import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { CategoryTable, StatTiles, type Stats } from "@/components/stats";
import { formatDate, formatRupees, IDEA_STATUS_LABEL } from "@/lib/format";
import type { FundResult, IdeaStatus } from "@/lib/types";

export const metadata = { title: "Scoreboard" };

type Feed = {
  we_did: { ref: string; title: string; category: string; note: string | null; at: string }[];
  ideas_decided: { id: string; title: string; status: IdeaStatus; note: string | null; at: string }[];
  we_couldnt: { ref: string | null; title: string; reason: string | null; at: string; kind: "issue" | "idea" }[];
};
type Board = {
  month_start: string;
  summary: Stats;
  by_category: (Stats & { category: string })[];
  locations: { code: string; name: string; type: string; responses: number; average: number | null }[];
  min_group_size: number;
  feed: Feed;
  ideas_threshold: number;
  ideas_near: { id: string; title: string; votes: number }[];
  fund: null | {
    id: string; name: string; budget: number; phase: "proposals" | "voting" | "closed";
    voting_opens_at: string; voting_closes_at: string;
    proposals: { title: string; cost: number }[];
    results: FundResult[] | null;
    turnout: { ballots: number; registered: number; turnout_pct: number | null } | null;
  };
};

export default async function ScoreboardPage() {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("scoreboard");
  if (error || !data) return <p>The scoreboard is not available right now.</p>;
  const b = data as Board;
  const month = new Intl.DateTimeFormat("en-IN", { month: "long", year: "numeric", timeZone: "Asia/Kolkata" }).format(new Date(b.month_start));
  const rated = b.locations.filter((l) => l.responses > 0);

  return (
    <div className="space-y-10">
      <header>
        <p className="text-sm font-semibold uppercase tracking-wide text-accent-dark">Public scoreboard · IMF, IIFT Kolkata</p>
        <h1 className="mt-1 text-3xl font-bold">You raise it. We fix it. Everyone sees it.</h1>
        <p className="mt-2 text-neutral-700">Aggregates only. No names, ever.</p>
      </header>

      <section aria-labelledby="month">
        <h2 id="month" className="mb-3 text-xl font-semibold">This month ({month})</h2>
        <StatTiles s={b.summary} />
      </section>

      <section aria-labelledby="cats">
        <h2 id="cats" className="mb-3 text-xl font-semibold">By category</h2>
        <CategoryTable rows={b.by_category} />
      </section>

      <section aria-labelledby="locs">
        <h2 id="locs" className="mb-1 text-xl font-semibold">Location ratings (last 30 days)</h2>
        <p className="mb-3 text-sm text-neutral-700">Averages are shown only once a place has at least {b.min_group_size} ratings.</p>
        {rated.length === 0 ? <p className="text-neutral-700">No ratings yet. Scan a QR code to rate a place.</p> : (
          <ul className="grid gap-2 sm:grid-cols-2">
            {rated.map((l) => (
              <li key={l.code} className="flex items-center justify-between rounded-md border border-neutral-200 px-3 py-2">
                <span>{l.name}</span>
                {l.average === null ? (
                  <span className="text-sm text-neutral-600">Not enough responses yet</span>
                ) : (
                  <span className="font-semibold tabular-nums">{Number(l.average).toFixed(1)} ★ <span className="font-normal text-neutral-600">({l.responses})</span></span>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="feed" className="grid gap-6 md:grid-cols-3">
        <h2 id="feed" className="sr-only">You Said, We Did, We Couldn&apos;t</h2>
        <div>
          <h3 className="mb-2 text-lg font-semibold">You Said, We Did</h3>
          <ul className="space-y-3">
            {b.feed.we_did.map((x) => (
              <li key={x.ref} className="border-l-4 border-green-500 pl-3">
                <p className="font-medium">{x.title}</p>
                {x.note && <p className="text-sm">{x.note}</p>}
                <p className="text-xs text-neutral-600">{x.category} · closed {formatDate(x.at)}</p>
              </li>
            ))}
            {!b.feed.we_did.length && <li className="text-neutral-700">Nothing closed yet.</li>}
          </ul>
        </div>
        <div>
          <h3 className="mb-2 text-lg font-semibold">Ideas decided</h3>
          <ul className="space-y-3">
            {b.feed.ideas_decided.map((x) => (
              <li key={x.id} className="border-l-4 border-blue-500 pl-3">
                <p className="font-medium">{x.title}</p>
                <p className="text-sm"><strong>{IDEA_STATUS_LABEL[x.status]}.</strong> {x.note}</p>
              </li>
            ))}
            {!b.feed.ideas_decided.length && <li className="text-neutral-700">No decisions yet.</li>}
          </ul>
        </div>
        <div>
          <h3 className="mb-2 text-lg font-semibold">We Couldn&apos;t</h3>
          <ul className="space-y-3">
            {b.feed.we_couldnt.map((x, i) => (
              <li key={i} className="border-l-4 border-neutral-700 pl-3">
                <p className="font-medium">{x.title}</p>
                <p className="text-sm">Why: {x.reason}</p>
              </li>
            ))}
            {!b.feed.we_couldnt.length && <li className="text-neutral-700">Nothing declined.</li>}
          </ul>
        </div>
      </section>

      <section aria-labelledby="ideas">
        <h2 id="ideas" className="mb-3 text-xl font-semibold">Ideas heading for council review</h2>
        <ul className="space-y-3">
          {b.ideas_near.map((i) => (
            <li key={i.id}>
              <div className="flex justify-between gap-2"><span className="font-medium">{i.title}</span><span className="tabular-nums">{i.votes} / {b.ideas_threshold}</span></div>
              <div className="mt-1 h-2 rounded bg-neutral-200" role="progressbar" aria-valuemin={0} aria-valuemax={b.ideas_threshold} aria-valuenow={i.votes} aria-label={`${i.title}: ${i.votes} of ${b.ideas_threshold} votes`}>
                <div className="h-2 rounded bg-accent" style={{ width: `${Math.min(100, (i.votes / b.ideas_threshold) * 100)}%` }} />
              </div>
            </li>
          ))}
          {!b.ideas_near.length && <li className="text-neutral-700">No ideas collecting votes right now.</li>}
        </ul>
      </section>

      {b.fund && (
        <section aria-labelledby="fund" className="rounded-lg border border-neutral-200 p-4">
          <h2 id="fund" className="text-xl font-semibold">{b.fund.name}</h2>
          <p className="text-neutral-700">
            Budget {formatRupees(b.fund.budget)} ·{" "}
            {b.fund.phase === "proposals" && `Voting opens ${formatDate(b.fund.voting_opens_at)}`}
            {b.fund.phase === "voting" && `Voting open until ${formatDate(b.fund.voting_closes_at)}`}
            {b.fund.phase === "closed" && b.fund.turnout && `Turnout ${b.fund.turnout.ballots} of ${b.fund.turnout.registered} (${b.fund.turnout.turnout_pct ?? 0}%)`}
          </p>
          {b.fund.results ? (
            <ol className="mt-3 space-y-1">
              {b.fund.results.map((r) => (
                <li key={r.proposal_id} className="flex justify-between gap-2">
                  <span>{r.rank}. {r.title} · {formatRupees(r.cost)}</span>
                  <span className="tabular-nums">{r.points} pts · <strong>{r.funded ? "Funded" : "Not funded"}</strong></span>
                </li>
              ))}
            </ol>
          ) : (
            <ul className="mt-3 list-disc space-y-1 pl-5">
              {b.fund.proposals.map((p) => <li key={p.title}>{p.title} · {formatRupees(p.cost)}</li>)}
            </ul>
          )}
          <Link href={`/fund/${b.fund.id}`} className="mt-3 inline-block underline">Open the Campus Fund</Link>
        </section>
      )}
    </div>
  );
}
