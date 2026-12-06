import { requireViewer } from "@/lib/session";
import { loadCategories, loadLocations } from "@/lib/data";
import { PageTitle } from "@/components/page-title";
import { IssueForm } from "./issue-form";

export const metadata = { title: "Raise an issue" };

export default async function NewIssuePage() {
  const { supabase, user } = await requireViewer();
  const [categories, locations] = await Promise.all([loadCategories(supabase), loadLocations(supabase)]);
  return (
    <div className="mx-auto max-w-xl">
      <PageTitle title="Raise an issue">Named owner, fixed deadline, and it is only closed when you say it is fixed.</PageTitle>
      <IssueForm userId={user.id} categories={categories} locations={locations} />
    </div>
  );
}
