"use server";

import { after } from "next/server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireViewer } from "@/lib/session";
import { dispatchPendingEmails } from "@/lib/email";
import type { ActionState, IssueStatus, Severity } from "@/lib/types";

const SEVERITIES: Severity[] = ["urgent", "routine", "policy"];
const UUID = /^[0-9a-f-]{36}$/i;

const friendly = (msg: string) =>
  msg.includes("Daily limit") || msg.includes("Only ") || msg.includes("Please") || msg.includes("cannot")
    ? msg
    : "Something went wrong. Please try again.";

export async function createIssue(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { supabase, user } = await requireViewer();
  const title = String(formData.get("title") ?? "").trim();
  const description = String(formData.get("description") ?? "").trim();
  const category_id = String(formData.get("category_id") ?? "");
  const location_id = String(formData.get("location_id") ?? "") || null;
  const severity = String(formData.get("severity") ?? "") as Severity;
  const is_anonymous = formData.get("is_anonymous") === "on";
  const photo_url = String(formData.get("photo_path") ?? "") || null;

  if (title.length < 4 || title.length > 140) return { error: "Give the issue a short title (4 to 140 characters)." };
  if (description.length > 4000) return { error: "Description is too long." };
  if (!UUID.test(category_id)) return { error: "Please choose a category." };
  if (location_id && !UUID.test(location_id)) return { error: "Unknown location." };
  if (!SEVERITIES.includes(severity)) return { error: "Please choose how urgent this is." };
  if (photo_url && !photo_url.startsWith(`${user.id}/`)) return { error: "Photo upload failed. Please try again." };

  const { data, error } = await supabase
    .from("issues")
    .insert({ title, description, category_id, location_id, severity, is_anonymous, photo_url, reporter_id: user.id, source: "form" })
    .select("ref")
    .single();
  if (error) return { error: friendly(error.message) };

  after(() => dispatchPendingEmails());
  redirect(`/issues/${data.ref}?new=1`);
}

export async function transitionIssue(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { supabase } = await requireViewer();
  const issueId = String(formData.get("issue_id") ?? "");
  const status = String(formData.get("status") ?? "") as IssueStatus;
  const note = String(formData.get("note") ?? "").trim() || null;
  const ref = String(formData.get("ref") ?? "");
  if (status === "declined" && (!note || note.length < 10))
    return { error: "Please write the reason (at least 10 characters). It is shown publicly under “We Couldn't”." };

  const { error } = await supabase.rpc("issue_transition", { p_issue_id: issueId, p_status: status, p_note: note });
  if (error) return { error: friendly(error.message) };

  after(() => dispatchPendingEmails());
  revalidatePath(`/issues/${ref}`);
  revalidatePath("/owner");
  revalidatePath("/my");
  const messages: Partial<Record<IssueStatus, string>> = {
    in_progress: "Marked in progress.",
    resolved_pending_confirmation: "Marked fixed. The student has been asked to confirm.",
    closed: "Thanks for confirming. Issue closed.",
    reopened: "Reopened with a new deadline. The owner has been told.",
    declined: "Declined. The reason is now public.",
  };
  return { ok: true, message: messages[status] };
}

export async function commentIssue(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { supabase } = await requireViewer();
  const issueId = String(formData.get("issue_id") ?? "");
  const message = String(formData.get("message") ?? "").trim();
  const ref = String(formData.get("ref") ?? "");
  if (!message) return { error: "Write a comment first." };
  const { error } = await supabase.rpc("issue_comment", { p_issue_id: issueId, p_message: message });
  if (error) return { error: friendly(error.message) };
  after(() => dispatchPendingEmails());
  revalidatePath(`/issues/${ref}`);
  return { ok: true, message: "Comment added." };
}

export async function supportIssue(issueId: string): Promise<ActionState> {
  const { supabase, user } = await requireViewer();
  const { error } = await supabase.from("issue_supports").insert({ issue_id: issueId, user_id: user.id });
  if (error && !error.message.includes("duplicate")) return { error: "Could not add your +1." };
  revalidatePath("/issues");
  return { ok: true, message: "Added your +1. The owner can see how many students are affected." };
}
