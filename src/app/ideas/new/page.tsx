import { requireViewer } from "@/lib/session";
import { PageTitle } from "@/components/page-title";
import { IdeaForm } from "./idea-form";

export const metadata = { title: "Post an idea" };

export default async function NewIdeaPage() {
  await requireViewer();
  return (
    <div className="mx-auto max-w-xl">
      <PageTitle title="Post an idea">Three questions. Keep it concrete.</PageTitle>
      <IdeaForm />
    </div>
  );
}
