"use server";

import { after } from "next/server";
import { requireViewer } from "@/lib/session";
import { dispatchPendingEmails } from "@/lib/email";
import { CHIPS, quickOutcome, quickTitle, severityForChips } from "@/lib/quick";
import type { Location } from "@/lib/types";

export type QuickState = { error?: string; done?: "rating" | "already_rated" | "issue"; ref?: string } | undefined;

export async function submitQuick(_prev: QuickState, formData: FormData): Promise<QuickState> {
  const { supabase, user } = await requireViewer();
  const code = String(formData.get("code") ?? "").toUpperCase();
  const rating = Number(formData.get("rating"));
  const note = String(formData.get("note") ?? "").trim().slice(0, 2000);
  const categoryId = String(formData.get("category_id") ?? "");
  const anonymous = formData.get("is_anonymous") === "on";
  const photo = String(formData.get("photo_path") ?? "") || null;

  const { data: loc } = await supabase.from("locations").select("*").eq("code", code).maybeSingle();
  if (!loc) return { error: "Unknown location." };
  const location = loc as Location;
  const chips = formData.getAll("chips").map(String).filter((c) => CHIPS[location.type].includes(c));

  if (!(rating >= 1 && rating <= 5)) return { error: "Tap a star rating first." };
  const outcome = quickOutcome(rating, chips, note);
  if (outcome === "need_detail") return { error: "What is wrong? Tick at least one problem or add a note." };
  if (photo && !photo.startsWith(`${user.id}/`)) return { error: "Photo upload failed." };

  let issueId: string | null = null;
  let ref: string | undefined;
  if (outcome === "issue") {
    const { data, error } = await supabase
      .from("issues")
      .insert({
        title: quickTitle(chips, note, location.name),
        description: note,
        category_id: categoryId,
        location_id: location.id,
        severity: severityForChips(chips),
        reporter_id: user.id,
        is_anonymous: anonymous,
        photo_url: photo,
        source: "qr",
      })
      .select("id, ref")
      .single();
    if (error) return { error: error.message.includes("Daily limit") ? error.message : "Could not raise the issue. Please try again." };
    issueId = data.id;
    ref = data.ref;
    after(() => dispatchPendingEmails());
  }

  // One rating per person per location per day; a repeat is simply skipped.
  const { error: rErr } = await supabase
    .from("location_ratings")
    .insert({ location_id: location.id, user_id: user.id, rating, issue_id: issueId });
  const duplicate = rErr?.code === "23505";

  if (outcome === "issue") return { done: "issue", ref };
  return { done: duplicate ? "already_rated" : "rating" };
}
