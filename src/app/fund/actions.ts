"use server";

import { revalidatePath } from "next/cache";
import { requireViewer } from "@/lib/session";
import type { ActionState } from "@/lib/types";

export async function saveBallot(roundId: string, rankings: string[]): Promise<ActionState> {
  const { supabase, user } = await requireViewer();
  const { error } = await supabase
    .from("fund_ballots")
    .upsert({ round_id: roundId, user_id: user.id, rankings }, { onConflict: "round_id,user_id" });
  if (error) {
    if (error.message.includes("rank every")) return { error: "Please rank every proposal." };
    return { error: "Voting is not open for this round." };
  }
  revalidatePath(`/fund/${roundId}`);
  return { ok: true, message: "Ballot saved. You can change it until voting closes." };
}
