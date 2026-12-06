import { notFound } from "next/navigation";
import { requireViewer } from "@/lib/session";
import { loadCategories } from "@/lib/data";
import { SUGGESTED_CATEGORY } from "@/lib/quick";
import type { Location } from "@/lib/types";
import { QuickForm } from "./quick-form";

export const metadata = { title: "Quick report" };

export default async function QuickReportPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const { supabase, user } = await requireViewer();
  const { data } = await supabase.from("locations").select("*").eq("code", code.toUpperCase()).eq("active", true).maybeSingle();
  if (!data) notFound();
  const location = data as Location;
  const categories = await loadCategories(supabase);
  const suggested = categories.find((c) => c.name === SUGGESTED_CATEGORY[location.type]) ?? categories[categories.length - 1];

  return (
    <div className="mx-auto max-w-md">
      <p className="text-sm font-semibold uppercase tracking-wide text-accent-dark">{location.code}</p>
      <h1 className="mb-4 text-2xl font-bold">{location.name}</h1>
      <QuickForm location={location} categories={categories} suggestedCategoryId={suggested?.id ?? ""} userId={user.id} />
    </div>
  );
}
