import type { Stats } from "@/components/stats";
import type { IdeaStatus } from "./types";

export type MonthlyReport = {
  month: string;
  summary: Stats;
  by_category: (Stats & { category: string })[];
  top_locations: { code: string; name: string; issues: number }[];
  feed: {
    we_did: { ref: string; title: string; category: string; note: string | null; at: string }[];
    ideas_decided: { id: string; title: string; status: IdeaStatus; note: string | null; at: string }[];
    we_couldnt: { ref: string | null; title: string; reason: string | null; at: string; kind: string }[];
  };
};

const v = (x: number | null | undefined, suffix = "") => (x === null || x === undefined ? "n/a" : `${x}${suffix}`);

const csvCell = (x: unknown) => {
  const s = x === null || x === undefined ? "" : String(x);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export function reportCsv(r: MonthlyReport): string {
  const rows: unknown[][] = [
    ["Pit Board monthly report", r.month.trim()],
    [],
    ["Category", "Raised", "Closed", "Declined", "Closed within deadline %", "Median hours to fix", "Reopen rate %", "Overdue now"],
    ...r.by_category.map((c) => [c.category, c.raised, c.closed, c.declined, c.within_deadline_pct, c.median_hours_to_close, c.reopen_rate_pct, c.overdue_now]),
    ["All", r.summary.raised, r.summary.closed, r.summary.declined, r.summary.within_deadline_pct, r.summary.median_hours_to_close, r.summary.reopen_rate_pct, r.summary.overdue_now],
    [],
    ["Top locations", "Code", "Issues"],
    ...r.top_locations.map((l) => [l.name, l.code, l.issues]),
    [],
    ["Section", "Ref", "Title", "Detail", "Date"],
    ...r.feed.we_did.map((x) => ["We Did", x.ref, x.title, x.note, x.at.slice(0, 10)]),
    ...r.feed.ideas_decided.map((x) => [`Idea ${x.status}`, "", x.title, x.note, x.at?.slice(0, 10)]),
    ...r.feed.we_couldnt.map((x) => ["We Couldn't", x.ref, x.title, x.reason, x.at?.slice(0, 10)]),
  ];
  return rows.map((row) => row.map(csvCell).join(",")).join("\n");
}

/** Plain text for the batch WhatsApp group (WhatsApp uses *bold*). */
export function reportText(r: MonthlyReport): string {
  const s = r.summary;
  const lines = [
    `*Pit Board: ${r.month.trim()}*`,
    `You raise it. We fix it. Everyone sees it.`,
    ``,
    `Raised: ${s.raised} · Closed: ${s.closed} · Declined: ${s.declined}`,
    `Closed within deadline: ${v(s.within_deadline_pct, "%")}`,
    `Median time to fix: ${v(s.median_hours_to_close, " h")}`,
    `Reopen rate: ${v(s.reopen_rate_pct, "%")} · Overdue now: ${s.overdue_now}`,
  ];
  if (r.top_locations.length) {
    lines.push("", "*Most reported places*", ...r.top_locations.map((l, i) => `${i + 1}. ${l.name} (${l.issues})`));
  }
  if (r.feed.we_did.length || r.feed.ideas_decided.length) {
    lines.push("", "*You Said, We Did*");
    lines.push(...r.feed.we_did.map((x) => `✅ ${x.title}${x.note ? ` — ${x.note}` : ""}`));
    lines.push(...r.feed.ideas_decided.map((x) => `💡 ${x.title} — ${x.status.replace("_", " ")}${x.note ? `: ${x.note}` : ""}`));
  }
  if (r.feed.we_couldnt.length) {
    lines.push("", "*We Couldn't*", ...r.feed.we_couldnt.map((x) => `✖ ${x.title} — ${x.reason ?? ""}`));
  }
  return lines.join("\n");
}
