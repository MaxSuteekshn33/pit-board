"use server";

import { after } from "next/server";
import { revalidatePath } from "next/cache";
import { requireRole, isCouncil, isGensec } from "@/lib/session";
import { dispatchPendingEmails } from "@/lib/email";
import type { ActionState } from "@/lib/types";

const s = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();
const orNull = (v: string) => (v === "" ? null : v);
const fail = (msg: string): ActionState => ({ error: msg });

export async function saveCategory(_p: ActionState, fd: FormData): Promise<ActionState> {
  const { supabase } = await requireRole(isGensec);
  const id = s(fd, "id");
  const row = {
    name: s(fd, "name"),
    description: orNull(s(fd, "description")),
    owner_id: orNull(s(fd, "owner_id")),
    admin_counterpart_id: orNull(s(fd, "admin_counterpart_id")),
    escalation_1_id: orNull(s(fd, "escalation_1_id")),
    escalation_2_label: s(fd, "escalation_2_label") || "Assistant Registrar",
    escalation_3_label: s(fd, "escalation_3_label") || "Head of Campus",
    active: fd.get("active") === "on",
  };
  if (row.name.length < 2) return fail("Category needs a name.");
  const { error } = id ? await supabase.from("categories").update(row).eq("id", id) : await supabase.from("categories").insert(row);
  if (error) return fail(error.message);
  revalidatePath("/admin/categories");
  return { ok: true, message: "Saved. New issues in this category go to the owner shown." };
}

export async function saveLocation(_p: ActionState, fd: FormData): Promise<ActionState> {
  const { supabase } = await requireRole(isGensec);
  const id = s(fd, "id");
  const floor = s(fd, "floor");
  const row = {
    code: s(fd, "code").toUpperCase(),
    name: s(fd, "name"),
    building: orNull(s(fd, "building")),
    floor: floor === "" ? null : Number(floor),
    type: s(fd, "type"),
    active: fd.get("active") === "on",
  };
  if (!/^[A-Z0-9][A-Z0-9-]{1,30}$/.test(row.code)) return fail("Code: capital letters, numbers and dashes only, e.g. CW-4-WR.");
  const { error } = id ? await supabase.from("locations").update(row).eq("id", id) : await supabase.from("locations").insert(row);
  if (error) return fail(error.code === "23505" ? "That code is already used." : error.message);
  revalidatePath("/admin/locations");
  return { ok: true, message: "Location saved." };
}

export async function setRole(_p: ActionState, fd: FormData): Promise<ActionState> {
  const { supabase } = await requireRole(isGensec);
  const { error } = await supabase.rpc("set_user_role", { p_user_id: s(fd, "user_id"), p_role: s(fd, "role") });
  if (error) return fail(error.message);
  revalidatePath("/admin/users");
  return { ok: true, message: "Role updated." };
}

export async function saveSettings(_p: ActionState, fd: FormData): Promise<ActionState> {
  const { supabase } = await requireRole(isGensec);
  const keys = ["ideas_threshold", "idea_decision_days", "auto_close_hours", "min_group_size_for_stats", "daily_issue_limit"];
  for (const key of keys) {
    const value = s(fd, key);
    if (!/^\d+$/.test(value) || Number(value) < 1) return fail(`${key.replaceAll("_", " ")} must be a whole number.`);
    const { error } = await supabase.from("settings").update({ value, updated_at: new Date().toISOString() }).eq("key", key);
    if (error) return fail(error.message);
  }
  const domains = s(fd, "allowed_email_domains").toLowerCase();
  if (!/^[a-z0-9.-]+(\s*,\s*[a-z0-9.-]+)*$/.test(domains)) return fail("Allowed domains: comma-separated, e.g. iift.edu");
  await supabase.from("settings").update({ value: domains }).eq("key", "allowed_email_domains");
  revalidatePath("/admin/settings");
  return { ok: true, message: "Settings saved." };
}

export async function reassignIssue(_p: ActionState, fd: FormData): Promise<ActionState> {
  const { supabase } = await requireRole(isGensec);
  const update: Record<string, string> = {};
  if (s(fd, "category_id")) update.category_id = s(fd, "category_id");
  if (s(fd, "severity")) update.severity = s(fd, "severity");
  const { error } = await supabase.from("issues").update(update).eq("id", s(fd, "issue_id"));
  if (error) return fail(error.message);
  after(() => dispatchPendingEmails());
  revalidatePath("/admin");
  return { ok: true, message: "Issue updated." };
}

export async function createRound(_p: ActionState, fd: FormData): Promise<ActionState> {
  const { supabase } = await requireRole(isGensec);
  const toIso = (k: string) => new Date(`${s(fd, k)}+05:30`).toISOString();
  try {
    const { error } = await supabase.from("fund_rounds").insert({
      name: s(fd, "name"),
      budget: Number(s(fd, "budget") || 100000),
      proposals_open_at: toIso("proposals_open_at"),
      voting_opens_at: toIso("voting_opens_at"),
      voting_closes_at: toIso("voting_closes_at"),
    });
    if (error) return fail(error.message.includes("check") ? "Dates must be in order: proposals, voting opens, voting closes." : error.message);
  } catch {
    return fail("Please fill in all the dates.");
  }
  revalidatePath("/admin/fund");
  return { ok: true, message: "Round created." };
}

export async function addProposal(_p: ActionState, fd: FormData): Promise<ActionState> {
  const { supabase, user } = await requireRole(isCouncil);
  const { error } = await supabase.from("fund_proposals").insert({
    round_id: s(fd, "round_id"), title: s(fd, "title"), description: s(fd, "description"),
    cost: Number(s(fd, "cost")), created_by: user.id,
  });
  if (error) return fail(error.message);
  revalidatePath("/admin/fund");
  return { ok: true, message: "Proposal added. Verify the cost, then approve it for the ballot." };
}

export async function updateProposal(_p: ActionState, fd: FormData): Promise<ActionState> {
  const { supabase, user } = await requireRole(isCouncil);
  const id = s(fd, "id");
  const op = s(fd, "op");
  let update: Record<string, unknown>;
  if (op === "verify") update = { cost: Number(s(fd, "cost")), cost_verified_by: user.id };
  else if (op === "approve") update = { approved_for_ballot: true };
  else if (op === "unapprove") update = { approved_for_ballot: false };
  else return fail("Unknown action");
  if (op === "verify") {
    // Changing the cost clears verification (trigger), so set cost first, then verify.
    const { error: e1 } = await supabase.from("fund_proposals").update({ cost: update.cost }).eq("id", id);
    if (e1) return fail(e1.message);
    update = { cost_verified_by: user.id };
  }
  const { error } = await supabase.from("fund_proposals").update(update).eq("id", id);
  if (error) return fail(error.message.includes("check") ? "Verify the cost before approving." : error.message);
  revalidatePath("/admin/fund");
  return { ok: true, message: op === "verify" ? "Cost verified." : "Ballot updated." };
}

export async function announceRound(_p: ActionState, fd: FormData): Promise<ActionState> {
  const { supabase } = await requireRole(isGensec);
  const { data, error } = await supabase.rpc("announce_fund_round", { p_round_id: s(fd, "round_id"), p_kind: s(fd, "kind") });
  if (error) return fail(error.message);
  after(() => dispatchPendingEmails(500));
  revalidatePath("/admin/fund");
  return { ok: true, message: `Sent to ${data} students.` };
}
