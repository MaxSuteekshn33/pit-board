export type Stats = {
  raised: number;
  closed: number;
  declined: number;
  within_deadline_pct: number | null;
  median_hours_to_close: number | null;
  reopen_rate_pct: number | null;
  overdue_now: number;
};

const dash = (v: number | null | undefined, suffix = "") => (v === null || v === undefined ? "—" : `${v}${suffix}`);

export function StatTiles({ s }: { s: Stats }) {
  const tiles = [
    { label: "Issues raised", value: dash(s.raised) },
    { label: "Closed", value: dash(s.closed) },
    { label: "Closed within deadline", value: dash(s.within_deadline_pct, "%") },
    { label: "Median hours to fix", value: dash(s.median_hours_to_close) },
    { label: "Reopen rate", value: dash(s.reopen_rate_pct, "%") },
    { label: "Overdue right now", value: dash(s.overdue_now), alert: s.overdue_now > 0 },
  ];
  return (
    <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
      {tiles.map((t) => (
        <div key={t.label} className={`rounded-lg border p-4 ${t.alert ? "border-red-400" : "border-neutral-200"}`}>
          <dt className="text-sm text-neutral-700">{t.label}</dt>
          <dd className={`mt-1 text-3xl font-bold tabular-nums ${t.alert ? "text-red-700" : ""}`}>{t.value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function CategoryTable({ rows }: { rows: (Stats & { category: string })[] }) {
  const max = Math.max(1, ...rows.map((r) => r.raised));
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[640px] text-left text-sm">
        <caption className="sr-only">Issues by category this month</caption>
        <thead className="border-b border-neutral-300">
          <tr>
            <th scope="col" className="py-2 pr-2">Category</th>
            <th scope="col" className="w-40 py-2 pr-2">Raised / closed</th>
            <th scope="col" className="py-2 pr-2 text-right">Raised</th>
            <th scope="col" className="py-2 pr-2 text-right">Closed</th>
            <th scope="col" className="py-2 pr-2 text-right">On time</th>
            <th scope="col" className="py-2 pr-2 text-right">Median h</th>
            <th scope="col" className="py-2 pr-2 text-right">Reopened</th>
            <th scope="col" className="py-2 text-right">Overdue</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.category} className="border-b border-neutral-100">
              <th scope="row" className="py-2 pr-2 font-medium">{r.category}</th>
              <td className="py-2 pr-2" aria-hidden>
                <div className="h-2 rounded bg-neutral-200" style={{ width: `${(r.raised / max) * 100}%`, minWidth: r.raised ? 4 : 0 }} />
                <div className="mt-1 h-2 rounded bg-accent" style={{ width: `${(r.closed / max) * 100}%`, minWidth: r.closed ? 4 : 0 }} />
              </td>
              <td className="py-2 pr-2 text-right tabular-nums">{r.raised}</td>
              <td className="py-2 pr-2 text-right tabular-nums">{r.closed}</td>
              <td className="py-2 pr-2 text-right tabular-nums">{dash(r.within_deadline_pct, "%")}</td>
              <td className="py-2 pr-2 text-right tabular-nums">{dash(r.median_hours_to_close)}</td>
              <td className="py-2 pr-2 text-right tabular-nums">{dash(r.reopen_rate_pct, "%")}</td>
              <td className={`py-2 text-right tabular-nums ${r.overdue_now ? "font-bold text-red-700" : ""}`}>{r.overdue_now}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-2 text-xs text-neutral-600">Bars: grey = raised, orange = closed. Same numbers are in the table.</p>
    </div>
  );
}
