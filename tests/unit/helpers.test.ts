import { describe, expect, it } from "vitest";
import { dueAtFor, timeLeftLabel } from "@/lib/format";
import { quickOutcome, quickTitle, severityForChips } from "@/lib/quick";
import { parseFrom } from "@/lib/sender";
import { reportCsv, reportText, type MonthlyReport } from "@/lib/report";

describe("deadline preview (mirrors the database)", () => {
  const t0 = new Date("2026-12-01T10:00:00Z");
  it.each([["urgent", 24], ["routine", 72], ["policy", 336]] as const)("%s is +%ih", (sev, h) => {
    expect(dueAtFor(sev, t0).getTime() - t0.getTime()).toBe(h * 3600e3);
  });
  it("labels overdue time", () => {
    expect(timeLeftLabel("2026-12-01T10:00:00Z", Date.parse("2026-12-01T13:30:00Z"))).toEqual({ label: "Overdue by 3h 30m", overdue: true });
  });
});

describe("QR quick form", () => {
  it("saves 4-5 stars with no problem as a rating only", () => {
    expect(quickOutcome(5, [], "")).toBe("rating_only");
    expect(quickOutcome(4, [], "  ")).toBe("rating_only");
  });
  it("creates an issue when a problem is ticked, even with 5 stars", () => {
    expect(quickOutcome(5, ["Dirty"], "")).toBe("issue");
  });
  it("asks for detail on a low rating with nothing ticked", () => {
    expect(quickOutcome(2, [], "")).toBe("need_detail");
  });
  it("marks water and safety as urgent", () => {
    expect(severityForChips(["Dirty", "No water"])).toBe("urgent");
    expect(severityForChips(["Dirty"])).toBe("routine");
  });
  it("builds a readable title", () => {
    expect(quickTitle(["No water", "Dirty"], "", "C wing 4th floor washroom")).toBe("No water, Dirty at C wing 4th floor washroom");
  });
});

describe("monthly report export", () => {
  const r: MonthlyReport = {
    month: "December 2026 ",
    summary: { raised: 10, closed: 6, declined: 1, within_deadline_pct: 83, median_hours_to_close: 20.5, reopen_rate_pct: 17, overdue_now: 2 },
    by_category: [{ category: "Mess & Food", raised: 4, closed: 3, declined: 0, within_deadline_pct: 100, median_hours_to_close: 10, reopen_rate_pct: 0, overdue_now: 0 }],
    top_locations: [{ code: "MESS-1", name: "Mess counter 1", issues: 3 }],
    feed: {
      we_did: [{ ref: "PB-0001", title: "Dirty plates, counter 1", category: "Mess & Food", note: "Extra staff", at: "2026-12-03T10:00:00Z" }],
      ideas_decided: [],
      we_couldnt: [{ ref: "PB-0002", title: "Personal ACs", reason: "Wiring load", at: "2026-12-04T10:00:00Z", kind: "issue" }],
    },
  };
  it("escapes CSV cells", () => {
    const csv = reportCsv(r);
    expect(csv).toContain('We Did,PB-0001,"Dirty plates, counter 1",Extra staff,2026-12-03');
    expect(csv).toContain("All,10,6,1,83,20.5,17,2");
  });
  it("produces WhatsApp-ready text", () => {
    const text = reportText(r);
    expect(text.split("\n")[0]).toBe("*Pit Board: December 2026*");
    expect(text).toContain("Closed within deadline: 83%");
    expect(text).toContain("*We Couldn't*\n✖ Personal ACs — Wiring load");
  });
});

describe("email sender parsing", () => {
  it("splits name and address", () => {
    expect(parseFrom("Pit Board <imf@example.com>")).toEqual({ name: "Pit Board", email: "imf@example.com" });
    expect(parseFrom("imf@example.com")).toEqual({ email: "imf@example.com" });
  });
});
