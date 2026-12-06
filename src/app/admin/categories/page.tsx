import { requireRole, isGensec } from "@/lib/session";
import { PageTitle } from "@/components/page-title";
import { ActionForm } from "@/components/submit-form";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { ROLE_LABEL } from "@/lib/format";
import type { Category, Role } from "@/lib/types";
import { saveCategory } from "../actions";

export const metadata = { title: "Categories & owners" };

function PersonSelect({ name, value, people, label }: { name: string; value: string | null; people: { id: string; full_name: string | null; role: Role }[]; label: string }) {
  return (
    <label className="text-sm font-semibold">{label}
      <Select name={name} defaultValue={value ?? ""}>
        <option value="">None</option>
        {people.map((p) => <option key={p.id} value={p.id}>{p.full_name ?? "(no name)"} · {ROLE_LABEL[p.role]}</option>)}
      </Select>
    </label>
  );
}

function CategoryFields({ c, staff }: { c?: Category; staff: { id: string; full_name: string | null; role: Role }[] }) {
  return (
    <>
      {c && <input type="hidden" name="id" value={c.id} />}
      <label className="text-sm font-semibold">Name<Input name="name" defaultValue={c?.name} required /></label>
      <label className="text-sm font-semibold">Description<Input name="description" defaultValue={c?.description ?? ""} /></label>
      <PersonSelect name="owner_id" value={c?.owner_id ?? null} people={staff} label="Owner (council member)" />
      <PersonSelect name="admin_counterpart_id" value={c?.admin_counterpart_id ?? null} people={staff} label="Admin counterpart (staff)" />
      <PersonSelect name="escalation_1_id" value={c?.escalation_1_id ?? null} people={staff} label="Escalation 1 (GenSec)" />
      <label className="text-sm font-semibold">Escalation 2<Input name="escalation_2_label" defaultValue={c?.escalation_2_label ?? "Assistant Registrar"} /></label>
      <label className="text-sm font-semibold">Escalation 3<Input name="escalation_3_label" defaultValue={c?.escalation_3_label ?? "Head of Campus"} /></label>
      <label className="flex items-center gap-2 self-end pb-3 text-sm font-semibold"><input type="checkbox" name="active" defaultChecked={c?.active ?? true} className="size-5" />Active</label>
    </>
  );
}

export default async function CategoriesPage() {
  const { supabase } = await requireRole(isGensec);
  const [{ data: cats }, { data: staff }] = await Promise.all([
    supabase.from("categories").select("*").order("sort_order").order("name"),
    supabase.from("profiles").select("id, full_name, role").neq("role", "student").order("full_name"),
  ]);
  const people = (staff ?? []) as { id: string; full_name: string | null; role: Role }[];
  return (
    <div className="space-y-6">
      <PageTitle title="Categories & owners">
        Each new issue is assigned to its category owner. Only people with a council or staff role appear here; set roles in Users &amp; roles.
      </PageTitle>
      {((cats ?? []) as Category[]).map((c) => (
        <details key={c.id} className="rounded-lg border border-neutral-200 p-4">
          <summary className="cursor-pointer font-semibold">{c.name}{!c.active && " (inactive)"} · Owner: {people.find((p) => p.id === c.owner_id)?.full_name ?? <span className="text-red-700">none set</span>}</summary>
          <ActionForm action={saveCategory} className="mt-3 grid gap-3 sm:grid-cols-2">
            <CategoryFields c={c} staff={people} />
            <Button className="sm:col-span-2" variant="dark">Save {c.name}</Button>
          </ActionForm>
        </details>
      ))}
      <details className="rounded-lg border border-dashed border-neutral-400 p-4">
        <summary className="cursor-pointer font-semibold">Add a category</summary>
        <ActionForm action={saveCategory} className="mt-3 grid gap-3 sm:grid-cols-2">
          <CategoryFields staff={people} />
          <Button className="sm:col-span-2">Add category</Button>
        </ActionForm>
      </details>
    </div>
  );
}
