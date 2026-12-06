import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Category, Location } from "@/lib/types";

export type CategoryWithOwner = Category & { owner_name: string | null };

export async function loadCategories(supabase: SupabaseClient, activeOnly = true): Promise<CategoryWithOwner[]> {
  let q = supabase.from("categories").select("*").order("sort_order").order("name");
  if (activeOnly) q = q.eq("active", true);
  const { data: cats } = await q;
  const ids = [...new Set((cats ?? []).map((c) => c.owner_id).filter(Boolean))];
  const { data: people } = ids.length ? await supabase.from("people").select("id, full_name").in("id", ids) : { data: [] };
  const names = new Map((people ?? []).map((p) => [p.id, p.full_name]));
  return (cats ?? []).map((c) => ({ ...c, owner_name: c.owner_id ? names.get(c.owner_id) ?? null : null }));
}

export async function loadLocations(supabase: SupabaseClient): Promise<Location[]> {
  const { data } = await supabase.from("locations").select("*").eq("active", true).order("building").order("floor").order("name");
  return (data ?? []) as Location[];
}

export async function signedPhotoUrl(supabase: SupabaseClient, path: string | null) {
  if (!path) return null;
  const { data } = await supabase.storage.from("issue-photos").createSignedUrl(path, 3600);
  return data?.signedUrl ?? null;
}
