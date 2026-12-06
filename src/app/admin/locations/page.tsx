import Link from "next/link";
import { requireRole, isGensec } from "@/lib/session";
import { PageTitle } from "@/components/page-title";
import { ActionForm } from "@/components/submit-form";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { appBaseUrl } from "@/lib/env";
import type { Location } from "@/lib/types";
import { saveLocation } from "../actions";

export const metadata = { title: "Locations & QR" };

const TYPES = ["washroom", "mess_counter", "common_room", "gym", "other"] as const;

function Fields({ l }: { l?: Location }) {
  return (
    <>
      {l && <input type="hidden" name="id" value={l.id} />}
      <label className="text-sm font-semibold">Code<Input name="code" defaultValue={l?.code} placeholder="CW-4-WR" required /></label>
      <label className="text-sm font-semibold">Name<Input name="name" defaultValue={l?.name} placeholder="C wing 4th floor washroom" required /></label>
      <label className="text-sm font-semibold">Building<Input name="building" defaultValue={l?.building ?? ""} /></label>
      <label className="text-sm font-semibold">Floor<Input name="floor" type="number" defaultValue={l?.floor ?? ""} /></label>
      <label className="text-sm font-semibold">Type
        <Select name="type" defaultValue={l?.type ?? "washroom"}>{TYPES.map((t) => <option key={t} value={t}>{t.replace("_", " ")}</option>)}</Select>
      </label>
      <label className="flex items-center gap-2 self-end pb-3 text-sm font-semibold"><input type="checkbox" name="active" defaultChecked={l?.active ?? true} className="size-5" />Active</label>
    </>
  );
}

export default async function LocationsPage() {
  const { supabase } = await requireRole(isGensec);
  const { data } = await supabase.from("locations").select("*").order("building").order("floor").order("code");
  const locations = (data ?? []) as Location[];
  return (
    <div className="space-y-6">
      <PageTitle title="Locations & QR codes">
        Each QR opens <code className="text-sm">{appBaseUrl()}/r/&lt;code&gt;</code>. Students who are not signed in log in once and come straight back.
      </PageTitle>
      <div className="flex flex-wrap gap-2">
        <Button asChild><Link href="/admin/locations/print">Printable A4 sheet (all, 6 per page)</Link></Button>
      </div>
      <form action="/admin/locations/print" className="space-y-2">
        <ul className="divide-y divide-neutral-200 rounded-lg border border-neutral-200">
          {locations.map((l) => (
            <li key={l.id} className="flex flex-wrap items-center gap-3 p-3">
              <input type="checkbox" name="codes" value={l.code} className="size-5" aria-label={`Select ${l.name} for printing`} />
              <div className="min-w-48 flex-1">
                <p className="font-semibold">{l.name}{!l.active && " (inactive)"}</p>
                <p className="font-mono text-sm text-neutral-700">{l.code} · {l.type.replace("_", " ")}</p>
              </div>
              <Button asChild size="sm" variant="outline"><a href={`/api/qr/${l.code}?download=1`}>Download QR (PNG)</a></Button>
              <Button asChild size="sm" variant="ghost"><Link href={`/r/${l.code}`}>Open form</Link></Button>
            </li>
          ))}
        </ul>
        <Button type="submit" variant="dark">Print selected</Button>
      </form>
      <details className="rounded-lg border border-dashed border-neutral-400 p-4">
        <summary className="cursor-pointer font-semibold">Add a location</summary>
        <ActionForm action={saveLocation} className="mt-3 grid gap-3 sm:grid-cols-2"><Fields /><Button className="sm:col-span-2">Add location</Button></ActionForm>
      </details>
      <details className="rounded-lg border border-neutral-200 p-4">
        <summary className="cursor-pointer font-semibold">Edit a location</summary>
        <div className="mt-3 space-y-4">
          {locations.map((l) => (
            <ActionForm key={l.id} action={saveLocation} className="grid gap-3 border-b border-neutral-200 pb-4 sm:grid-cols-3">
              <Fields l={l} /><Button size="sm" variant="outline" className="sm:col-span-3 sm:w-40">Save {l.code}</Button>
            </ActionForm>
          ))}
        </div>
      </details>
    </div>
  );
}
