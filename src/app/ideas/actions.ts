"use server";

import { after } from "next/server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireViewer } from "@/lib/session";
import { dispatchPendingEmails } from "@/lib/email";
import type { ActionState, IdeaStatus } from "@/lib/types";

export async function createIdea(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { supabase, user } = await requireViewer();
  const get = (k: string) => String(formData.get(k) ?? "").trim();
  const title = get("title");
  const problem = get("problem");
  const proposed_change = get("proposed_change");
  const who_benefits = get("who_benefits");
  const needs_money = formData.get("needs_money") === "on";
  const cost = needs_money ? Number(get("estimated_cost")) : null;

  if (title.length < 4) return { error: "Give the idea a short title." };
  if (!problem || !proposed_change || !who_benefits) return { error: "Please answer all three questions." };
  if (needs_money && !(cost! > 0)) return { error: "Enter a rough cost in rupees." };

  const { data, error } = await supabase
    .from("ideas")
    .insert({ title, problem, proposed_change, who_benefits, needs_money, estimated_cost: cost, author_id: user.id })
    .select("id")
    .single();
  if (error) return { error: "Could not post the idea. Please try again." };
  redirect(`/ideas/${data.id}`);
}

export async function toggleVote(ideaId: string, vote: boolean): Promise<ActionState> {
  const { supabase, user } = await requireViewer();
  const { error } = vote
    ? await supabase.from("idea_votes").insert({ idea_id: ideaId, user_id: user.id })
    : await supabase.from("idea_votes").delete().eq("idea_id", ideaId).eq("user_id", user.id);
  if (error && error.code !== "23505") return { error: "Voting is closed for this idea." };
  after(() => dispatchPendingEmails());
  revalidatePath("/ideas");
  revalidatePath(`/ideas/${ideaId}`);
  return { ok: true };
}

export async function decideIdea(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { supabase } = await requireViewer();
  const id = String(formData.get("idea_id"));
  const { error } = await supabase.rpc("decide_idea", {
    p_idea_id: id,
    p_status: String(formData.get("status")) as IdeaStatus,
    p_note: String(formData.get("note") ?? ""),
  });
  if (error) return { error: error.message };
  after(() => dispatchPendingEmails());
  revalidatePath(`/ideas/${id}`);
  revalidatePath("/admin/ideas");
  return { ok: true, message: "Decision posted. The author and voters have been notified." };
}

export async function sendIdeaToFund(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { supabase } = await requireViewer();
  const { error } = await supabase.rpc("send_idea_to_fund", {
    p_idea_id: String(formData.get("idea_id")),
    p_round_id: String(formData.get("round_id")),
  });
  if (error) return { error: error.message };
  revalidatePath("/admin/fund");
  return { ok: true, message: "Added to the Campus Fund round as a proposal. Verify its cost before approving it for the ballot." };
}
