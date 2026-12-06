"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { requireViewer } from "@/lib/session";
import { safeNext } from "@/lib/auth/domain";
import { BATCHES, HOSTELS } from "@/lib/format";
import { SESSION_MAX_AGE } from "@/lib/env";
import type { ActionState } from "@/lib/types";

export async function saveProfile(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { supabase, user } = await requireViewer();
  const full_name = String(formData.get("full_name") ?? "").trim();
  const batch = String(formData.get("batch") ?? "");
  const hostel = String(formData.get("hostel") ?? "");
  const room = String(formData.get("room") ?? "").trim() || null;
  const phone = String(formData.get("phone") ?? "").trim() || null;

  if (full_name.length < 2) return { error: "Please enter your full name." };
  if (!(BATCHES as readonly string[]).includes(batch)) return { error: "Please choose your batch." };
  if (!(HOSTELS as readonly string[]).includes(hostel)) return { error: "Please choose your hostel." };
  if (phone && !/^[+0-9 -]{8,20}$/.test(phone)) return { error: "Phone number looks wrong." };

  const { error } = await supabase
    .from("profiles")
    .update({ full_name, batch, hostel, room, phone, onboarded_at: new Date().toISOString() })
    .eq("id", user.id);
  if (error) return { error: "Could not save your profile. Please try again." };

  (await cookies()).set("pb_onboarded", user.id, { maxAge: SESSION_MAX_AGE, httpOnly: true, sameSite: "lax", path: "/" });
  redirect(safeNext(String(formData.get("next") ?? "")));
}
