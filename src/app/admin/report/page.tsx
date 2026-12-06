import { requireRole, isGensec } from "@/lib/session";
import { PageTitle } from "@/components/page-title";
import { CategoryTable, StatTiles } from "@/components/stats";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatDate, IDEA_STATUS_LABEL } from "@/lib/format";
import type { MonthlyReport } from "@/lib/report";
import { ReportTools } from "./report-tools";

export const metadata = { title: "Monthly report" };

export default async function ReportPage({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  const sp = await searchParams;
  const { supabase } = await requireRole(isGensec);
  const nowIst = new Date(Date.now() + 5.5 * 3600 * 1000);
  const month = sp.month && /^\d{4}-\d{2}$/.test(sp.month) ? sp.month : nowIst.toISOString().slice(0, 7);
  const { data, error } = await supabase.rpc("monthly_report", { p_month: `${month}-01` });
  const report = data as MonthlyReport | null;

  return (
    <div className="space-y-8">
      <PageTitle title="Monthly report" />
      <form className="no-print flex flex-wrap items-end gap-2">
        <label className="text-sm font-semibold">Month<Input type="month" name="month" defaultValue={month} /></label>
        <Button variant="dark">Show</Button>
      </form>
      {error || !report ? <p role="alert">Could not build the report.</p> : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-2xl font-bold">{report.month.trim()}</h2>
            <ReportTools report={report} slug={month} />
          </div>
          <StatTiles s={report.summary} />
          <section>
            <h3 className="mb-2 text-lg font-semibold">By category</h3>
            <CategoryTable rows={report.by_category} />
          </section>
          <section>
            <h3 className="mb-2 text-lg font-semibold">Top 5 locations by issues</h3>
            <ol className="list-decimal pl-6">
              {report.top_locations.map((l) => <li key={l.code}>{l.name} <span className="text-neutral-600">({l.code})</span>: {l.issues}</li>)}
              {!report.top_locations.length && <li className="list-none text-neutral-700">No location-tagged issues.</li>}
            </ol>
          </section>
          <section className="grid gap-6 md:grid-cols-3">
            <div>
              <h3 className="mb-2 text-lg font-semibold">You Said, We Did</h3>
              <ul className="space-y-2">{report.feed.we_did.map((x) => <li key={x.ref}><strong>{x.ref}</strong> {x.title}{x.note ? `: ${x.note}` : ""} <span className="text-sm text-neutral-600">({formatDate(x.at)})</span></li>)}</ul>
            </div>
            <div>
              <h3 className="mb-2 text-lg font-semibold">Ideas decided</h3>
              <ul className="space-y-2">{report.feed.ideas_decided.map((x) => <li key={x.id}>{x.title}: <strong>{IDEA_STATUS_LABEL[x.status]}</strong>{x.note ? `. ${x.note}` : ""}</li>)}</ul>
            </div>
            <div>
              <h3 className="mb-2 text-lg font-semibold">We Couldn&apos;t</h3>
              <ul className="space-y-2">{report.feed.we_couldnt.map((x, i) => <li key={i}>{x.title}: {x.reason}</li>)}</ul>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
