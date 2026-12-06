import { requireRole, isGensec } from "@/lib/session";
import { loadCategories, loadLocations } from "@/lib/data";
import { appBaseUrl } from "@/lib/env";
import { PageTitle } from "@/components/page-title";
import { IssueCard } from "@/components/issue-card";
import { CopyButton } from "@/components/copy-button";
import { ActionForm } from "@/components/submit-form";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { ESCALATION_LABEL, formatDateTime, SEVERITY_SHORT, STATUS_LABEL } from "@/lib/format";
import type { IssueStatus, PublicIssue, Severity } from "@/lib/types";
import { reassignIssue } from "./actions";

export const metadata = { title: "Admin" };

type SP = { category?: string; status?: string; severity?: string; overdue?: string; location?: string; from?: string; to?: string };

export default async function AdminIssues({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const { supabase } = await requireRole(isGensec);
  const [categories, locations] = await Promise.all([loadCategories(supabase, false), loadLocations(supabase)]);

  let q = supabase.from("public_issues").select("*").order("created_at", { ascending: false }).limit(300);
  if (sp.category) q = q.eq("category_id", sp.category);
  if (sp.status) q = q.eq("status", sp.status);
  if (sp.severity) q = q.eq("severity", sp.severity);
  if (sp.location) q = q.eq("location_id", sp.location);
  if (sp.overdue === "1") q = q.eq("is_overdue", true);
  if (sp.from) q = q.gte("created_at", new Date(`${sp.from}T00:00:00+05:30`).toISOString());
  if (sp.to) q = q.lt("created_at", new Date(new Date(`${sp.to}T00:00:00+05:30`).getTime() + 86400000).toISOString());
  const [{ data }, { data: esc }] = await Promise.all([
    q,
    supabase.from("public_issues").select("*").gte("escalation_level", 2).in("status", ["open", "in_progress", "reopened"]).order("escalation_level", { ascending: false }).order("due_at"),
  ]);
  const issues = (data ?? []) as PublicIssue[];
  const escalated = (esc ?? []) as PublicIssue[];

  const escText = [
    `Pit Board escalations, ${formatDateTime(new Date().toISOString())}`,
    "",
    ...escalated.map((i) =>
      `${i.ref}: ${i.title}\n${i.category_name}${i.location_name ? ` · ${i.location_name}` : ""} · Owner: ${i.owner_name ?? "none"}\nDeadline was ${formatDateTime(i.due_at)} · ${ESCALATION_LABEL[i.escalation_level]}\n${appBaseUrl()}/issues/${i.ref}\n`),
  ].join("\n");

  return (
    <div className="space-y-8">
      <PageTitle title="All issues" />

      {escalated.length > 0 && (
        <section className="rounded-lg border-2 border-red-400 p-4">
          <h2 className="text-lg font-semibold text-red-800">Escalation list ({escalated.length})</h2>
          <p className="mb-2 text-sm text-neutral-700">Past level 2. Forward this list to the Assistant Registrar / Head of Campus.</p>
          <ul className="mb-3 list-disc pl-5">
            {escalated.map((i) => <li key={i.id}><a href={`/issues/${i.ref}`} className="underline">{i.ref}</a> {i.title} · {ESCALATION_LABEL[i.escalation_level]}</li>)}
          </ul>
          <CopyButton text={escText} label="Copy escalation list" />
        </section>
      )}

      <form className="grid grid-cols-2 gap-2 sm:grid-cols-4" role="search" aria-label="Filter issues">
        <Select name="category" defaultValue={sp.category ?? ""} aria-label="Category">
          <option value="">All categories</option>
          {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </Select>
        <Select name="status" defaultValue={sp.status ?? ""} aria-label="Status">
          <option value="">All statuses</option>
          {(Object.keys(STATUS_LABEL) as IssueStatus[]).map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
        </Select>
        <Select name="severity" defaultValue={sp.severity ?? ""} aria-label="Severity">
          <option value="">All severities</option>
          {(Object.keys(SEVERITY_SHORT) as Severity[]).map((s) => <option key={s} value={s}>{SEVERITY_SHORT[s]}</option>)}
        </Select>
        <Select name="location" defaultValue={sp.location ?? ""} aria-label="Location">
          <option value="">All locations</option>
          {locations.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
        </Select>
        <label className="text-sm">From<Input type="date" name="from" defaultValue={sp.from} /></label>
        <label className="text-sm">To<Input type="date" name="to" defaultValue={sp.to} /></label>
        <label className="flex items-center gap-2 self-end pb-3"><input type="checkbox" name="overdue" value="1" defaultChecked={sp.overdue === "1"} className="size-5" />Overdue only</label>
        <div className="flex gap-2 self-end"><Button type="submit" variant="dark">Filter</Button><Button asChild variant="ghost"><a href="/admin">Clear</a></Button></div>
      </form>

      <p className="text-sm text-neutral-700">{issues.length} issues{issues.length === 300 ? " (showing the latest 300)" : ""}</p>
      <ul className="space-y-3">
        {issues.map((i) => (
          <IssueCard key={i.id} issue={i}>
            <p className="mt-1 text-sm text-neutral-700">Reporter: {i.reporter_name}{i.is_anonymous ? " (anonymous to students)" : ""} · raised {formatDateTime(i.created_at)}</p>
            {["open", "in_progress", "reopened"].includes(i.status) && (
              <details className="mt-2">
                <summary className="cursor-pointer text-sm font-medium underline">Reassign</summary>
                <ActionForm action={reassignIssue} className="mt-2 flex flex-wrap items-end gap-2">
                  <input type="hidden" name="issue_id" value={i.id} />
                  <Select name="category_id" defaultValue={i.category_id} aria-label="Category" className="w-auto">
                    {categories.map((c) => <option key={c.id} value={c.id}>{c.name} ({c.owner_name ?? "no owner"})</option>)}
                  </Select>
                  <Select name="severity" defaultValue={i.severity} aria-label="Severity" className="w-auto">
                    {(Object.keys(SEVERITY_SHORT) as Severity[]).map((s) => <option key={s} value={s}>{SEVERITY_SHORT[s]}</option>)}
                  </Select>
                  <Button size="sm" variant="dark">Save</Button>
                </ActionForm>
              </details>
            )}
          </IssueCard>
        ))}
      </ul>
    </div>
  );
}
