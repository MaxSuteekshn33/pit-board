import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { Profile, Role } from "@/lib/types";

export const getViewer = cache(async () => {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { supabase, user: null, profile: null };
  const { data: profile } = await supabase.from("profiles").select("*").eq("id", user.id).maybeSingle();
  return { supabase, user, profile: profile as Profile | null };
});

export async function requireViewer() {
  const v = await getViewer();
  if (!v.user || !v.profile) redirect("/login");
  return { supabase: v.supabase, user: v.user, profile: v.profile };
}

export const isGensec = (role?: Role | null) => role === "gensec" || role === "superadmin";
export const isCouncil = (role?: Role | null) => role === "owner" || isGensec(role);
export const isStaff = (role?: Role | null) => role === "admin_counterpart" || isCouncil(role);

export async function requireRole(check: (role: Role) => boolean) {
  const v = await requireViewer();
  if (!check(v.profile.role)) redirect("/?denied=1");
  return v;
}
