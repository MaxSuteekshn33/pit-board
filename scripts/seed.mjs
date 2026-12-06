// Seeds Pit Board: categories, locations, the superadmin, and (unless --no-demo)
// demo users, 15 sample issues, 5 ideas and a Campus Fund round with 5 proposals.
//
//   node --env-file=.env.local scripts/seed.mjs            # everything
//   node --env-file=.env.local scripts/seed.mjs --no-demo  # production: no sample data
//
// Needs NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY and SEED_ADMIN_EMAIL.
import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
const adminEmail = process.env.SEED_ADMIN_EMAIL?.trim().toLowerCase();
const domain = (process.env.ALLOWED_EMAIL_DOMAINS ?? "iift.edu").split(",")[0].trim().toLowerCase();
const withDemo = !process.argv.includes("--no-demo");

if (!url || !key || (!adminEmail && withDemo)) {
  console.error("Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (and SEED_ADMIN_EMAIL for demo data) first.");
  process.exit(1);
}
const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });

const must = ({ data, error }, what) => {
  if (error) throw new Error(`${what}: ${error.message}`);
  return data;
};
const hoursAgo = (h) => new Date(Date.now() - h * 3600e3).toISOString();
const hoursFromNow = (h) => new Date(Date.now() + h * 3600e3).toISOString();

// --------------------------------------------------------------------------
// Reference data
// --------------------------------------------------------------------------
const CATEGORIES = [
  ["Mess & Food", "Food quality, hygiene, menu and mess timings"],
  ["Hostel Maintenance", "Rooms, furniture, doors, windows, fans"],
  ["Housekeeping & Washrooms", "Cleaning, washrooms, supplies"],
  ["Water & Electricity", "Water supply, power cuts, geysers, lights"],
  ["IT & Wi-Fi", "Campus Wi-Fi, LAN, printers, ERP access"],
  ["Academics & Timetable", "Timetable clashes, classrooms, exams"],
  ["Sports & Gym", "Gym equipment, courts, sports kit"],
  ["Safety & Medical", "Security, first aid, medical room"],
  ["Clubs & Events", "Venues, approvals, event logistics"],
  ["Other", "Anything else"],
];

const LOCATIONS = [
  ...[3, 4, 5, 6, 7].map((f) => ({ code: `CW-${f}-WR`, name: `C wing ${f}th floor washroom`, building: "C wing", floor: f, type: "washroom" })),
  ...[4, 5, 6].map((f) => ({ code: `WW-${f}-WR`, name: `W wing ${f}th floor washroom`, building: "W wing", floor: f, type: "washroom" })),
  ...[2, 3, 4, 5, 6].map((f) => ({
    code: `GH-${f}-WR`, name: `Girls' hostel ${f}${f === 2 ? "nd" : f === 3 ? "rd" : "th"} floor washroom`, building: "Girls' hostel", floor: f, type: "washroom",
  })),
  ...[1, 2, 3].map((n) => ({ code: `MESS-${n}`, name: `Mess counter ${n}`, building: "Mess", floor: 0, type: "mess_counter" })),
  { code: "CW-CR", name: "C wing common room", building: "C wing", floor: 0, type: "common_room" },
  { code: "WW-CR", name: "W wing common room", building: "W wing", floor: 0, type: "common_room" },
  { code: "GH-CR", name: "Girls' hostel common room", building: "Girls' hostel", floor: 0, type: "common_room" },
  { code: "GYM", name: "Gym", building: "Sports block", floor: 0, type: "gym" },
  { code: "BADMINTON", name: "Badminton court", building: "Sports block", floor: 0, type: "other" },
];

async function ensureUser(email, profile) {
  let id;
  const created = await db.auth.admin.createUser({ email, email_confirm: true, user_metadata: { full_name: profile.full_name } });
  if (created.error) {
    if (!/already|registered|exists/i.test(created.error.message)) throw new Error(`${email}: ${created.error.message}`);
    for (let page = 1; !id; page++) {
      const { data, error } = await db.auth.admin.listUsers({ page, perPage: 1000 });
      if (error) throw error;
      id = data.users.find((u) => u.email?.toLowerCase() === email)?.id;
      if (data.users.length < 1000) break;
    }
    if (!id) throw new Error(`Could not find existing user ${email}`);
  } else {
    id = created.data.user.id;
  }
  must(await db.from("profiles").update({ ...profile, onboarded_at: new Date().toISOString() }).eq("id", id), `profile ${email}`);
  return id;
}

async function main() {
  console.log("Categories…");
  must(await db.from("categories").upsert(
    CATEGORIES.map(([name, description], i) => ({ name, description, sort_order: i })), { onConflict: "name" },
  ), "categories");
  console.log("Locations…");
  must(await db.from("locations").upsert(LOCATIONS, { onConflict: "code" }), "locations");

  if (!adminEmail) {
    console.log("No SEED_ADMIN_EMAIL: skipped the superadmin. Sign in once, then run: npm run seed:prod with SEED_ADMIN_EMAIL set.");
    return;
  }
  console.log(`Superadmin ${adminEmail}…`);
  const admin = await ensureUser(adminEmail, { full_name: "GenSec (setup)", role: "superadmin", batch: "2025-27", hostel: "C wing" });

  const cats = Object.fromEntries(must(await db.from("categories").select("id, name"), "categories").map((c) => [c.name, c.id]));
  must(await db.from("categories").update({ escalation_1_id: admin }).is("escalation_1_id", null), "escalation");
  must(await db.from("categories").update({ owner_id: admin }).is("owner_id", null), "default owners");

  if (!withDemo) {
    console.log("Done (no demo data).");
    return;
  }

  const existing = must(await db.from("fund_rounds").select("id").eq("name", "Campus Fund - Term 2"), "check");
  if (existing.length) {
    console.log("Demo data already present; skipping.");
    return;
  }

  console.log("Demo users…");
  const demo = (n) => `pitboard.demo.${n}@${domain}`;
  const hostelRep = await ensureUser(demo("hostelrep"), { full_name: "Demo Hostel Rep", role: "owner", batch: "2025-27", hostel: "C wing" });
  const messRep = await ensureUser(demo("messrep"), { full_name: "Demo Mess Rep", role: "owner", batch: "2025-27", hostel: "Girls' hostel" });
  const estate = await ensureUser(demo("estate"), { full_name: "Demo Estate Office", role: "admin_counterpart", batch: "2025-27", hostel: "Day scholar" });
  const students = [];
  for (let i = 1; i <= 12; i++) {
    students.push(await ensureUser(demo(`student${i}`), {
      full_name: `Demo Student ${i}`, role: "student", batch: i % 2 ? "2025-27" : "2026-28",
      hostel: ["C wing", "W wing", "Girls' hostel", "Day scholar"][i % 4],
    }));
  }

  for (const [name, owner, counterpart] of [
    ["Hostel Maintenance", hostelRep, estate], ["Housekeeping & Washrooms", hostelRep, estate],
    ["Water & Electricity", hostelRep, estate], ["Mess & Food", messRep, null],
  ]) {
    must(await db.from("categories").update({ owner_id: owner, admin_counterpart_id: counterpart }).eq("id", cats[name]), name);
  }
  const ownerOf = { "Hostel Maintenance": hostelRep, "Housekeeping & Washrooms": hostelRep, "Water & Electricity": hostelRep, "Mess & Food": messRep };
  const locs = Object.fromEntries(must(await db.from("locations").select("id, code"), "locations").map((l) => [l.code, l.id]));

  console.log("15 sample issues…");
  const SLA = { urgent: 24, routine: 72, policy: 336 };
  // [title, category, location, severity, status, created hours ago, extra]
  const ISSUES = [
    ["No water in C wing 4th floor washroom", "Water & Electricity", "CW-4-WR", "urgent", "open", 3, {}],
    ["Geyser not working, W wing 5th floor", "Water & Electricity", "WW-5-WR", "urgent", "open", 30, {}],
    ["Mess dal too watery at dinner", "Mess & Food", "MESS-2", "routine", "open", 10, { anon: true }],
    ["Wi-Fi drops every evening in W wing", "IT & Wi-Fi", null, "routine", "open", 20, {}],
    ["Broken tap in Girls' hostel 3rd floor washroom", "Housekeeping & Washrooms", "GH-3-WR", "routine", "in_progress", 40, {}],
    ["Treadmill belt slipping", "Sports & Gym", "GYM", "routine", "in_progress", 170, { escalation: 2 }],
    ["Room 512 window does not lock", "Hostel Maintenance", null, "urgent", "in_progress", 12, {}],
    ["Light not working in C wing 6th floor washroom", "Water & Electricity", "CW-6-WR", "routine", "resolved_pending_confirmation", 50, { resolvedAgo: 6, note: "Tube light replaced." }],
    ["Dirty plates at mess counter 1", "Mess & Food", "MESS-1", "routine", "resolved_pending_confirmation", 30, { resolvedAgo: 20, note: "Extra dishwashing staff added at lunch.", anon: true }],
    ["Badminton court net torn", "Sports & Gym", "BADMINTON", "routine", "closed", 300, { resolvedAgo: 260, note: "New net installed." }],
    ["Blocked drain in W wing 4th floor washroom", "Housekeeping & Washrooms", "WW-4-WR", "urgent", "closed", 200, { resolvedAgo: 185, note: "Drain cleared by plumber." }],
    ["Common room TV remote missing", "Hostel Maintenance", "CW-CR", "routine", "closed", 150, { resolvedAgo: 60, note: "Remote replaced, now kept at the warden desk.", reopened: 1 }],
    ["Library open till 2 am during exams", "Academics & Timetable", null, "policy", "closed", 400, { resolvedAgo: 100, note: "Approved for end-term exam weeks." }],
    ["Personal AC units in hostel rooms", "Hostel Maintenance", null, "policy", "declined", 250, { declined: "Hostel wiring cannot take the load; institute policy does not allow personal ACs this year." }],
    ["Mess ran out of rotis at 9:30 pm", "Mess & Food", "MESS-3", "routine", "reopened", 90, { reopened: 1 }],
  ];

  for (const [i, [title, cat, loc, severity, status, ago, x]] of ISSUES.entries()) {
    const created = hoursAgo(ago);
    const reporter = students[i % students.length];
    const due = x.reopened && status === "reopened" ? hoursFromNow(SLA[severity] - 5) : new Date(Date.parse(created) + SLA[severity] * 3600e3).toISOString();
    const resolved = x.resolvedAgo ? hoursAgo(x.resolvedAgo) : null;
    const closedAt = status === "closed" ? hoursAgo(Math.max(1, (x.resolvedAgo ?? 2) - 10)) : status === "declined" ? hoursAgo(ago - 30) : null;
    const issue = must(await db.from("issues").insert({
      title, description: "Sample issue created by the seed script.", category_id: cats[cat], location_id: loc ? locs[loc] : null,
      severity, status, reporter_id: reporter, is_anonymous: !!x.anon, source: loc ? "qr" : "form",
      owner_id: ownerOf[cat] ?? admin, created_at: created, due_at: due,
      escalation_level: x.escalation ?? 0, resolution_note: x.note ?? null, decline_reason: x.declined ?? null,
      resolved_at: status === "closed" || status === "resolved_pending_confirmation" ? resolved : null,
      confirmed_at: status === "closed" ? closedAt : null, closed_at: closedAt, reopen_count: x.reopened ?? 0,
    }).select("id").single(), title);

    const owner = ownerOf[cat] ?? admin;
    const events = [];
    if (["in_progress", "resolved_pending_confirmation", "closed"].includes(status) || x.reopened)
      events.push({ actor_id: owner, type: "status_change", message: "Work started", created_at: hoursAgo(ago - 1) });
    if (x.escalation) {
      events.push({ type: "escalated", message: "Overdue: deadline passed. GenSec notified.", created_at: hoursAgo(ago - SLA[severity]) });
      events.push({ type: "escalated", message: "Escalated to Assistant Registrar", created_at: hoursAgo(ago - SLA[severity] - 72) });
    }
    if (x.reopened) {
      events.push({ actor_id: owner, type: "status_change", message: "Marked fixed", created_at: hoursAgo(ago - 5) });
      events.push({ actor_id: reporter, type: "reopened", message: "Still a problem", created_at: hoursAgo(ago - 8) });
    }
    if (resolved) events.push({ actor_id: owner, type: "status_change", message: `Marked fixed: ${x.note}`, created_at: resolved });
    if (status === "closed") events.push({ actor_id: reporter, type: "confirmed", message: "Reporter confirmed the fix", created_at: closedAt });
    if (status === "declined") events.push({ actor_id: owner, type: "declined", message: x.declined, created_at: closedAt });
    if (events.length) must(await db.from("issue_events").insert(events.map((e) => ({ issue_id: issue.id, ...e }))), "events");
  }

  console.log("5 sample ideas…");
  const IDEAS = [
    ["Late-night mess counter till 1 am", "Nothing to eat after 11 pm during placements prep.", "Keep one counter open till 1 am with a limited menu.", "Everyone studying late", false, null, 9],
    ["Water cooler on every hostel floor", "Students walk two floors for cold water.", "Install a cooler with filter on each floor.", "All hostel residents", true, 60000, 12],
    ["Printed timetable outside each classroom", "Room changes are missed.", "Print and update the weekly timetable outside each room.", "Both batches", false, null, 4],
    ["Gym open from 5:30 am", "Gym opens at 7, clashes with 8 am classes.", "Open at 5:30 am with the attendant shifted earlier.", "Gym users", false, null, 7],
    ["Second-hand book exchange shelf", "Books are bought new every term.", "One shelf in the library for swapping books.", "Both batches", true, 8000, 3],
  ];
  const ideaIds = [];
  for (const [title, problem, proposed_change, who_benefits, needs_money, estimated_cost, votes] of IDEAS) {
    const idea = must(await db.from("ideas").insert({
      title, problem, proposed_change, who_benefits, needs_money, estimated_cost, author_id: students[ideaIds.length], created_at: hoursAgo(400 - ideaIds.length * 40),
    }).select("id").single(), title);
    ideaIds.push(idea.id);
    const voters = students.filter((s) => s !== students[ideaIds.length - 1]).slice(0, votes);
    if (voters.length) must(await db.from("idea_votes").insert(voters.map((user_id) => ({ idea_id: idea.id, user_id }))), "votes");
  }
  must(await db.from("ideas").update({ status: "under_review", reached_threshold_at: hoursAgo(48), decision_due_at: hoursFromNow(24 * 28) }).eq("id", ideaIds[0]), "idea review");
  must(await db.from("ideas").update({ status: "accepted", decision_note: "Approved. Sent to the Campus Fund for the cooler purchase.", decided_at: hoursAgo(30) }).eq("id", ideaIds[1]), "idea accepted");
  must(await db.from("ideas").update({ status: "declined", decision_note: "The attendant contract cannot be changed this term; we will raise it at renewal in April.", decided_at: hoursAgo(10) }).eq("id", ideaIds[3]), "idea declined");

  console.log("Campus Fund round with 5 proposals…");
  const round = must(await db.from("fund_rounds").insert({
    name: "Campus Fund - Term 2", budget: 100000,
    proposals_open_at: hoursAgo(24 * 7), voting_opens_at: hoursFromNow(24 * 7), voting_closes_at: hoursFromNow(24 * 14),
  }).select("id").single(), "round");
  const PROPOSALS = [
    ["Water coolers for C and W wing", "Four coolers with filters, one per two floors.", 60000, ideaIds[1]],
    ["New gym mats and dumbbell rack", "Replace torn mats; rack for loose weights.", 35000, null],
    ["Reading lamps for the library", "20 LED desk lamps for the quiet zone.", 18000, null],
    ["Book exchange shelf", "Shelf and labels for swapping books.", 8000, ideaIds[4]],
    ["Badminton court lighting", "Two flood lights for evening play.", 45000, null],
  ];
  must(await db.from("fund_proposals").insert(PROPOSALS.map(([title, description, cost, idea_id]) => ({
    round_id: round.id, title, description, cost, idea_id, cost_verified_by: admin, approved_for_ballot: true, created_by: admin,
  }))), "proposals");

  // Sample data must not email the demo addresses.
  must(await db.from("notifications").update({ emailed_at: new Date().toISOString() }).is("emailed_at", null), "silence demo emails");
  console.log("Done. Demo accounts use pitboard.demo.*@" + domain + " and cannot sign in unless that mailbox exists.");
}

main().catch((e) => {
  console.error(e.message ?? e);
  process.exit(1);
});
