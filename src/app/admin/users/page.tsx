import { requireRole, isGensec } from "@/lib/session";
import { PageTitle } from "@/components/page-title";
import { ActionForm } from "@/components/submit-form";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { ROLE_LABEL } from "@/lib/format";
import type { Profile, Role } from "@/lib/types";
import { setRole } from "../actions";

export const metadata = { title: "Users & roles" };

export default async function UsersPage({ searchParams }: { searchParams: Promise<{ q?: string; role?: string }> }) {
  const sp = await searchParams;
  const { supabase, profile: me } = await requireRole(isGensec);
  let q = supabase.from("profiles").select("*").order("role").order("full_name").limit(300);
  if (sp.q) q = q.or(`full_name.ilike.%${sp.q.replace(/[%,()]/g, "")}%,email.ilike.%${sp.q.replace(/[%,()]/g, "")}%`);
  if (sp.role) q = q.eq("role", sp.role);
  const { data } = await q;
  const users = (data ?? []) as Profile[];
  const roles = (Object.keys(ROLE_LABEL) as Role[]).filter((r) => r !== "superadmin" || me.role === "superadmin");

  return (
    <div className="space-y-4">
      <PageTitle title="Users & roles">Only the GenSec and superadmin can change roles. Only a superadmin can grant superadmin.</PageTitle>
      <form className="flex flex-wrap gap-2" role="search">
        <Input name="q" defaultValue={sp.q} placeholder="Search name or email" className="max-w-xs" aria-label="Search users" />
        <Select name="role" defaultValue={sp.role ?? ""} className="w-auto" aria-label="Role">
          <option value="">All roles</option>
          {(Object.keys(ROLE_LABEL) as Role[]).map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}
        </Select>
        <Button variant="dark">Search</Button>
      </form>
      <ul className="divide-y divide-neutral-200 rounded-lg border border-neutral-200">
        {users.map((u) => (
          <li key={u.id} className="flex flex-wrap items-center gap-3 p-3">
            <div className="min-w-48 flex-1">
              <p className="font-semibold">{u.full_name ?? "(profile not completed)"}</p>
              <p className="text-sm text-neutral-700">{u.email}{u.batch ? ` · ${u.batch}` : ""}{u.hostel ? ` · ${u.hostel}` : ""}</p>
            </div>
            <ActionForm action={setRole} className="flex flex-wrap items-center gap-2">
              <input type="hidden" name="user_id" value={u.id} />
              <Select name="role" defaultValue={u.role} aria-label={`Role for ${u.full_name ?? u.email}`} className="w-auto"
                disabled={u.role === "superadmin" && me.role !== "superadmin"}>
                {(u.role === "superadmin" && me.role !== "superadmin" ? ["superadmin" as Role] : roles).map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}
              </Select>
              <Button size="sm" variant="outline">Save</Button>
            </ActionForm>
          </li>
        ))}
      </ul>
    </div>
  );
}
