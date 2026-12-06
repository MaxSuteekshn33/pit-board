import { beforeAll, describe, expect, it } from "vitest";
import { TestDb, expectError } from "./harness";

let db: TestDb;
let student: string;
let other: string;
let owner: string;
let counterpart: string;
let gensec: string;
let cat: string;

beforeAll(async () => {
  db = await TestDb.create();
  gensec = await db.createUser("gensec@iift.edu", "gensec", "Gen Sec");
  owner = await db.createUser("hostel.rep@iift.edu", "owner", "Hostel Rep");
  counterpart = await db.createUser("estate.office@iift.edu", "admin_counterpart", "Estate Office");
  student = await db.createUser("asha@iift.edu", "student", "Asha");
  other = await db.createUser("ravi@iift.edu", "student", "Ravi");
  cat = await db.createCategory("Hostel Maintenance", owner, counterpart);
  // These tests raise many issues as the same student; the limit is tested on its own below.
  await db.system("update settings set value = '1000' where key = 'daily_issue_limit'");
}, 60_000);

describe("email domain lock (database trigger)", () => {
  it("rejects a non-IIFT email on auth.users insert", async () => {
    await expectError(
      db.system("insert into auth.users (email) values ('someone@gmail.com')"),
      /Please use your IIFT email address/,
    );
  });

  it("rejects look-alike domains and is case-insensitive for real ones", async () => {
    await expectError(db.system("insert into auth.users (email) values ('x@iift.edu.evil.com')"));
    await expectError(db.system("insert into auth.users (email) values ('x@notiift.edu')"));
    const rows = await db.system("insert into auth.users (email) values ('Mixed.Case@IIFT.EDU') returning id");
    expect(rows).toHaveLength(1);
  });

  it("blocks changing an account's email to another domain", async () => {
    await expectError(
      db.system("update auth.users set email = 'asha@yahoo.com' where id = $1", [student]),
      /IIFT email/,
    );
  });

  it("creates a profile with role student on sign-up", async () => {
    const id = await db.createUser("new.student@iift.edu");
    const [p] = await db.system<{ role: string; email: string }>("select role, email from profiles where id = $1", [id]);
    expect(p).toEqual({ role: "student", email: "new.student@iift.edu" });
  });

  it("does not let a student promote themselves", async () => {
    await expectError(db.as(student, "update profiles set role = 'gensec' where id = auth.uid()"));
    await expectError(db.as(student, "select set_user_role(auth.uid(), 'gensec')"), /Only the GenSec/);
    const [p] = await db.system<{ role: string }>("select role from profiles where id = $1", [student]);
    expect(p.role).toBe("student");
  });
});

describe("anonymous issues", () => {
  let anonIssue: string;
  beforeAll(async () => {
    anonIssue = (await db.raiseIssue(student, cat, { anonymous: true, title: "Broken window in room 412" })).id;
  });

  it("hides the reporter from other students", async () => {
    const [row] = await db.as<{ reporter_id: string | null; reporter_name: string }>(
      other, "select reporter_id, reporter_name from public_issues where id = $1", [anonIssue],
    );
    expect(row.reporter_id).toBeNull();
    expect(row.reporter_name).toBe("Anonymous student");
  });

  it("does not expose the base table row to other students", async () => {
    const rows = await db.as(other, "select reporter_id from issues where id = $1", [anonIssue]);
    expect(rows).toHaveLength(0);
  });

  it("hides the reporter on the timeline too", async () => {
    const events = await db.as<{ actor_id: string | null; actor_name: string; type: string }>(
      other, "select actor_id, actor_name, type from public_issue_events where issue_id = $1 and type = 'created'", [anonIssue],
    );
    expect(events[0]).toMatchObject({ actor_id: null, actor_name: "Anonymous student" });
    const direct = await db.as(other, "select * from issue_events where issue_id = $1", [anonIssue]);
    expect(direct).toHaveLength(0);
  });

  it("shows the reporter to the reporter, the owner and the GenSec, not the admin counterpart", async () => {
    for (const viewer of [student, owner, gensec]) {
      const [row] = await db.as<{ reporter_id: string }>(viewer, "select reporter_id from public_issues where id = $1", [anonIssue]);
      expect(row.reporter_id).toBe(student);
    }
    const [row] = await db.as<{ reporter_id: string | null }>(counterpart, "select reporter_id from public_issues where id = $1", [anonIssue]);
    expect(row.reporter_id).toBeNull();
  });

  it("is not visible at all without signing in", async () => {
    await expectError(db.anon("select * from public_issues"), /permission denied/);
    await expectError(db.anon("select * from issues"), /permission denied/);
  });
});

describe("issue permissions", () => {
  it("students can only raise issues as themselves", async () => {
    await expectError(
      db.as(student, "insert into issues (title, category_id, reporter_id) values ('Fan broken', $1, $2)", [cat, other]),
    );
  });

  it("a student cannot change another student's issue status", async () => {
    const { id } = await db.raiseIssue(other, cat);
    const updated = await db.as(student, "update issues set status = 'in_progress' where id = $1 returning id", [id]);
    expect(updated).toHaveLength(0); // RLS: the row is not theirs to update
    await expectError(db.as(student, "select issue_transition($1, 'in_progress')", [id]), /owner or admin counterpart/);
    await expectError(db.as(student, "select issue_transition($1, 'resolved_pending_confirmation')", [id]), /Only the owner/);
    expect((await db.issue(id)).status).toBe("open");
  });

  it("a reporter cannot resolve or close their own issue before it is fixed", async () => {
    const { id } = await db.raiseIssue(student, cat);
    await expectError(db.as(student, "select issue_transition($1, 'resolved_pending_confirmation')", [id]));
    await expectError(db.as(student, "select issue_transition($1, 'closed')", [id]), /confirm/);
    await expectError(db.as(student, "update issues set due_at = now() + interval '90 days' where id = $1", [id]));
  });

  it("owner starts and resolves; only the reporter confirms", async () => {
    const { id } = await db.raiseIssue(student, cat);
    await db.as(counterpart, "select issue_transition($1, 'in_progress')", [id]);
    await expectError(db.as(counterpart, "select issue_transition($1, 'resolved_pending_confirmation')", [id]));
    await db.as(owner, "select issue_transition($1, 'resolved_pending_confirmation', 'Plumber replaced the valve')", [id]);
    const resolved = await db.issue(id);
    expect(resolved.status).toBe("resolved_pending_confirmation");
    expect(resolved.resolved_at).not.toBeNull();
    await expectError(db.as(owner, "select issue_transition($1, 'closed')", [id]), /Only the student who raised/);
    await expectError(db.as(gensec, "select issue_transition($1, 'closed')", [id]), /Only the student who raised/);
    await db.as(student, "select issue_transition($1, 'closed')", [id]);
    const closed = await db.issue(id);
    expect(closed.status).toBe("closed");
    expect(closed.confirmed_at).not.toBeNull();
    const types = await db.system<{ type: string }>("select type from issue_events where issue_id = $1 order by id", [id]);
    expect(types.map((t) => t.type)).toEqual(["created", "assigned", "status_change", "status_change", "confirmed"]);
  });

  it("reopening increments the count and resets the deadline", async () => {
    const { id } = await db.raiseIssue(student, cat, { severity: "urgent" });
    await db.as(owner, "select issue_transition($1, 'resolved_pending_confirmation')", [id]);
    await db.as(student, "select issue_transition($1, 'reopened', 'Still leaking')", [id]);
    const row = await db.issue(id);
    expect(row.status).toBe("reopened");
    expect(row.reopen_count).toBe(1);
    const [{ hours }] = await db.system<{ hours: number }>(
      "select round(extract(epoch from due_at - now()) / 3600) as hours from issues where id = $1", [id],
    );
    expect(Number(hours)).toBe(24);
  });

  it("declining needs a written reason", async () => {
    const { id } = await db.raiseIssue(student, cat);
    await expectError(db.as(owner, "select issue_transition($1, 'declined', 'no')", [id]), /written reason/);
    await db.as(owner, "select issue_transition($1, 'declined', 'Hostel rules do not allow personal ACs')", [id]);
    expect((await db.issue(id)).decline_reason).toBe("Hostel rules do not allow personal ACs");
  });

  it("limits each student to 10 new issues per day", async () => {
    await db.system("update settings set value = '10' where key = 'daily_issue_limit'");
    const spammer = await db.createUser("spam@iift.edu");
    for (let i = 0; i < 10; i++) await db.raiseIssue(spammer, cat, { title: `Issue number ${i}` });
    await expectError(db.raiseIssue(spammer, cat), /Daily limit/);
    await db.system("update settings set value = '1000' where key = 'daily_issue_limit'");
  });
});

describe("deadlines", () => {
  it.each([
    ["urgent", 24],
    ["routine", 72],
    ["policy", 14 * 24],
  ])("%s issues are due %i hours after creation", async (severity, hours) => {
    const { id } = await db.raiseIssue(student, cat, { severity });
    const [row] = await db.system<{ h: number; interim_h: number | null }>(
      `select extract(epoch from due_at - created_at) / 3600 as h,
              extract(epoch from interim_due_at - created_at) / 3600 as interim_h
       from issues where id = $1`, [id],
    );
    expect(Number(row.h)).toBe(hours);
    expect(row.interim_h === null ? null : Number(row.interim_h)).toBe(severity === "policy" ? 120 : null);
  });

  it("ignores a due_at or status the student tries to set", async () => {
    const [row] = await db.as<{ status: string; h: number }>(
      student,
      `insert into issues (title, category_id, reporter_id, severity, status, due_at)
       values ('Tap broken', $1, auth.uid(), 'routine', 'closed', now() + interval '1 year')
       returning status, extract(epoch from due_at - created_at) / 3600 as h`, [cat],
    );
    expect(row.status).toBe("open");
    expect(Number(row.h)).toBe(72);
  });
});

describe("escalation", () => {
  const levelAt = async (id: string, offsetHours: number) => {
    await db.system(
      "select run_sla_jobs((select due_at from issues where id = $1) + make_interval(secs => $2 * 3600.0))",
      [id, offsetHours],
    );
    return Number((await db.issue(id)).escalation_level);
  };

  it("urgent: level 1 after the deadline, 2 at +24h, 3 at a further +48h", async () => {
    const { id } = await db.raiseIssue(student, cat, { severity: "urgent" });
    expect(await levelAt(id, -0.1)).toBe(0);
    expect(await levelAt(id, 0.1)).toBe(1);
    expect(await levelAt(id, 23.9)).toBe(1);
    expect(await levelAt(id, 24.1)).toBe(2);
    expect(await levelAt(id, 71.9)).toBe(2);
    expect(await levelAt(id, 72.1)).toBe(3);
    const events = await db.system<{ message: string }>(
      "select message from issue_events where issue_id = $1 and type = 'escalated' order by id", [id],
    );
    expect(events.map((e) => e.message)).toEqual([
      "Overdue: deadline passed. GenSec notified.",
      "Escalated to Assistant Registrar",
      "Escalated to Head of Campus",
    ]);
    const [{ n }] = await db.system<{ n: number }>(
      "select count(*)::int as n from notifications where user_id = $1 and kind = 'issue_escalated'", [gensec],
    );
    expect(n).toBeGreaterThanOrEqual(3);
  });

  it("routine: level 2 only after +72h past the deadline", async () => {
    const { id } = await db.raiseIssue(student, cat, { severity: "routine" });
    expect(await levelAt(id, 71)).toBe(1);
    expect(await levelAt(id, 73)).toBe(2);
    expect(await levelAt(id, 121)).toBe(3);
  });

  it("jumps straight to the right level and writes every step", async () => {
    const { id } = await db.raiseIssue(student, cat, { severity: "urgent" });
    expect(await levelAt(id, 100)).toBe(3);
    const [{ n }] = await db.system<{ n: number }>(
      "select count(*)::int as n from issue_events where issue_id = $1 and type = 'escalated'", [id],
    );
    expect(n).toBe(3);
  });

  it("does not escalate issues awaiting confirmation or declined", async () => {
    const { id } = await db.raiseIssue(student, cat, { severity: "urgent" });
    await db.as(owner, "select issue_transition($1, 'resolved_pending_confirmation')", [id]);
    expect(await levelAt(id, 30)).toBe(0);
  });
});

describe("auto-close", () => {
  it("closes 48 hours after resolution if the reporter does not answer", async () => {
    const { id } = await db.raiseIssue(student, cat);
    await db.as(owner, "select issue_transition($1, 'resolved_pending_confirmation')", [id]);
    await db.system("select run_sla_jobs((select resolved_at from issues where id = $1) + interval '47 hours 59 minutes')", [id]);
    expect((await db.issue(id)).status).toBe("resolved_pending_confirmation");
    await db.system("select run_sla_jobs((select resolved_at from issues where id = $1) + interval '48 hours')", [id]);
    const row = await db.issue(id);
    expect(row.status).toBe("closed");
    expect(row.confirmed_at).toBeNull();
    const [e] = await db.system<{ type: string }>(
      "select type from issue_events where issue_id = $1 order by id desc limit 1", [id],
    );
    expect(e.type).toBe("auto_closed");
  });
});

describe("ideas", () => {
  it("moves to under_review exactly when votes reach the threshold", async () => {
    await db.system("update settings set value = '5' where key = 'ideas_threshold'");
    const [idea] = await db.as<{ id: string }>(
      student,
      `insert into ideas (title, problem, proposed_change, who_benefits)
       values ('Late-night mess counter', 'No food after 11pm', 'Open one counter till 1am', 'Everyone') returning id`,
    );
    const voters = await Promise.all([1, 2, 3, 4, 5].map((n) => db.createUser(`voter${n}@iift.edu`)));
    for (let i = 0; i < 4; i++) await db.as(voters[i], "insert into idea_votes (idea_id) values ($1)", [idea.id]);
    let [row] = await db.system<{ status: string; vote_count: number }>("select status, vote_count from ideas where id = $1", [idea.id]);
    expect(row).toEqual({ status: "collecting", vote_count: 4 });

    await db.as(voters[4], "insert into idea_votes (idea_id) values ($1)", [idea.id]);
    [row] = await db.system("select status, vote_count, decision_due_at is not null as has_due from ideas where id = $1", [idea.id]);
    expect(row).toMatchObject({ status: "under_review", vote_count: 5, has_due: true });
    await db.system("update settings set value = '22' where key = 'ideas_threshold'");
  });

  it("allows one vote per user per idea", async () => {
    const [idea] = await db.as<{ id: string }>(
      student,
      `insert into ideas (title, problem, proposed_change, who_benefits)
       values ('Gym hours', 'Closes too early', 'Open till 11pm', 'Gym users') returning id`,
    );
    await db.as(other, "insert into idea_votes (idea_id) values ($1)", [idea.id]);
    await expectError(db.as(other, "insert into idea_votes (idea_id) values ($1)", [idea.id]), /duplicate key/);
    await expectError(db.as(other, "insert into idea_votes (idea_id, user_id) values ($1, $2)", [idea.id, student]));
    const [row] = await db.system<{ vote_count: number }>("select vote_count from ideas where id = $1", [idea.id]);
    expect(row.vote_count).toBe(1);
  });
});

describe("Campus Fund", () => {
  let round: string;
  const proposals: Record<string, string> = {};

  beforeAll(async () => {
    [{ id: round }] = await db.system<{ id: string }>(
      `insert into fund_rounds (name, budget, proposals_open_at, voting_opens_at, voting_closes_at)
       values ('Campus Fund - Test', 100000, now() - interval '10 days', now() - interval '1 day', now() + interval '1 day')
       returning id`,
    );
    for (const [title, cost] of [["Water coolers", 60000], ["Gym mats", 50000], ["Library lamps", 30000]] as const) {
      const [p] = await db.system<{ id: string }>(
        `insert into fund_proposals (round_id, title, cost, cost_verified_by, approved_for_ballot)
         values ($1, $2, $3, $4, true) returning id`, [round, title, cost, gensec],
      );
      proposals[title] = p.id;
    }
  });

  const ballot = (...titles: string[]) => JSON.stringify(titles.map((t) => proposals[t]));

  it("allows one ballot per user per round, editable while voting is open", async () => {
    await db.as(student, "insert into fund_ballots (round_id, rankings) values ($1, $2)", [round, ballot("Water coolers", "Gym mats", "Library lamps")]);
    await expectError(
      db.as(student, "insert into fund_ballots (round_id, rankings) values ($1, $2)", [round, ballot("Gym mats", "Water coolers", "Library lamps")]),
      /duplicate key/,
    );
    const changed = await db.as(student, "update fund_ballots set rankings = $2 where round_id = $1 returning user_id",
      [round, ballot("Water coolers", "Library lamps", "Gym mats")]);
    expect(changed).toHaveLength(1);
  });

  it("rejects incomplete ballots and ballots for someone else", async () => {
    await expectError(db.as(other, "insert into fund_ballots (round_id, rankings) values ($1, $2)", [round, ballot("Gym mats")]), /rank every proposal/);
    await expectError(db.as(other, "insert into fund_ballots (round_id, user_id, rankings) values ($1, $2, $3)",
      [round, owner, ballot("Water coolers", "Gym mats", "Library lamps")]));
  });

  it("keeps ballots secret", async () => {
    await db.as(other, "insert into fund_ballots (round_id, rankings) values ($1, $2)", [round, ballot("Gym mats", "Library lamps", "Water coolers")]);
    const seen = await db.as(other, "select user_id from fund_ballots where round_id = $1", [round]);
    expect(seen).toEqual([{ user_id: other }]);
    await expectError(db.as(other, "select * from fund_results($1)", [round]), /after voting closes/);
  });

  it("funds by points and skips proposals that no longer fit the budget", async () => {
    // Ballots so far: student [Water 3, Lamps 2, Gym 1], other [Gym 3, Lamps 2, Water 1].
    await db.as(owner, "insert into fund_ballots (round_id, rankings) values ($1, $2)", [round, ballot("Water coolers", "Gym mats", "Library lamps")]);
    // Totals: Water 3+1+3 = 7, Lamps 2+2+1 = 5, Gym 1+3+2 = 6.
    await db.system("update fund_rounds set voting_closes_at = now() - interval '1 minute' where id = $1", [round]);
    const results = await db.as<{ title: string; points: number; funded: boolean }>(
      student, "select title, points::int as points, funded from fund_results($1) order by rank", [round],
    );
    expect(results).toEqual([
      { title: "Water coolers", points: 7, funded: true },   // 60,000 -> 40,000 left
      { title: "Gym mats", points: 6, funded: false },       // 50,000 does not fit
      { title: "Library lamps", points: 5, funded: true },   // 30,000 fits -> 10,000 left
    ]);
  });

  it("rejects ballots after voting closes", async () => {
    const late = await db.createUser("late@iift.edu");
    await expectError(
      db.as(late, "insert into fund_ballots (round_id, rankings) values ($1, $2)", [round, ballot("Water coolers", "Gym mats", "Library lamps")]),
      /row-level security/,
    );
  });
});

describe("public scoreboard", () => {
  it("is readable without signing in and contains no names", async () => {
    const [row] = await db.anon<{ scoreboard: Record<string, unknown> }>("select scoreboard()");
    const json = JSON.stringify(row.scoreboard);
    expect(row.scoreboard).toHaveProperty("summary");
    for (const name of ["Asha", "Ravi", "Hostel Rep", "asha@iift.edu"]) expect(json).not.toContain(name);
  });

  it("hides location averages below the minimum group size", async () => {
    const [loc] = await db.system<{ id: string }>(
      "insert into locations (code, name, type) values ('CW-4-WR', 'C wing 4th floor washroom', 'washroom') returning id",
    );
    await db.as(student, "insert into location_ratings (location_id, rating) values ($1, 5)", [loc.id]);
    await expectError(db.as(student, "insert into location_ratings (location_id, rating) values ($1, 4)", [loc.id]), /duplicate key/);
    const [row] = await db.anon<{ scoreboard: { locations: { code: string; average: number | null; responses: number }[] } }>("select scoreboard()");
    const cw = row.scoreboard.locations.find((l) => l.code === "CW-4-WR")!;
    expect(cw).toMatchObject({ responses: 1, average: null });
  });

  it("does not let anonymous visitors run anything else", async () => {
    await expectError(db.anon("select run_sla_jobs()"), /permission denied/);
    await expectError(db.anon("select monthly_report(current_date)"), /permission denied/);
    await expectError(db.as(student, "select monthly_report(current_date)"), /GenSec only/);
  });
});
