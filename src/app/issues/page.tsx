import Link from "next/link";
import { requireViewer } from "@/lib/session";
import { loadCategories } from "@/lib/data";
import { PageTitle } from "@/components/page-title";
import { IssueCard } from "@/components/issue-card";
import { Select } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import type { PublicIssue } from "@/lib/types";

export const metadata = { title: "All issues" };

const VIEWS = {
  active: { label: "Open now", statuses: ["open", "in_progress", "reopened", "resolved_pending_confirmation"] },
  closed: { label: "Closed", statuses: ["closed"] },
  declined: { label: "Declined", statuses: ["declined"] },
} as const;

export default async function IssuesPage({ searchParams }: { searchParams: Promise<{ view?: string; category?: string }> }) {
  const sp = await searchParams;
  const view = (sp.view && sp.view in VIEWS ? sp.view : "active") as keyof typeof VIEWS;
  const { supabase } = await requireViewer();
  const categories = await loadCategories(supabase, false);

  let q = supabase.from("public_issues").select("*").in("status", [...VIEWS[view].statuses]).limit(100);
  q = view === "active" ? q.order("due_at") : q.order("closed_at", { ascending: false });
  if (sp.category) q = q.eq("category_id", sp.category);
  const { data } = await q;
  const issues = (data ?? []) as PublicIssue[];

  return (
    <div>
      <PageTitle title="All issues">Everything raised on campus, with its owner and deadline.</PageTitle>
      <form className="mb-4 flex flex-wrap items-end gap-2" role="search">
        <div>
          <label htmlFor="view" className="block text-sm font-semibold">Show</label>
          <Select id="view" name="view" defaultValue={view}>
            {Object.entries(VIEWS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
          </Select>
        </div>
        <div>
          <label htmlFor="category" className="block text-sm font-semibold">Category</label>
          <Select id="category" name="category" defaultValue={sp.category ?? ""}>
            <option value="">All categories</option>
            {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </Select>
        </div>
        <Button type="submit" variant="dark">Apply</Button>
      </form>
      {issues.length === 0 ? (
        <p className="text-neutral-700">Nothing here. <Link href="/issues/new" className="underline">Raise an issue</Link>.</p>
      ) : (
        <ul className="space-y-3">{issues.map((i) => <IssueCard key={i.id} issue={i} />)}</ul>
      )}
    </div>
  );
}
