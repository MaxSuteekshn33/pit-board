"use client";

import { useActionState, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input, Select, Textarea } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { FormMessage } from "@/components/page-title";
import { PhotoInput } from "@/components/photo-input";
import { SimilarIssues } from "@/components/similar-issues";
import { dueAtFor, formatDateTime, SEVERITY_LABEL } from "@/lib/format";
import type { CategoryWithOwner } from "@/lib/data";
import type { Location, Severity } from "@/lib/types";
import { createIssue } from "../actions";

export function IssueForm({ userId, categories, locations }: { userId: string; categories: CategoryWithOwner[]; locations: Location[] }) {
  const [state, action, pending] = useActionState(createIssue, undefined);
  const [title, setTitle] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [locationId, setLocationId] = useState("");
  const [severity, setSeverity] = useState<Severity>("routine");

  const category = categories.find((c) => c.id === categoryId);
  const due = useMemo(() => formatDateTime(dueAtFor(severity).toISOString()), [severity]);

  return (
    <form action={action} className="space-y-5">
      <FormMessage state={state} />

      <div className="space-y-1">
        <Label htmlFor="title">What is the problem?</Label>
        <Input id="title" name="title" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={140}
          placeholder="e.g. No water in C wing 4th floor washroom" required />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1">
          <Label htmlFor="category_id">Category</Label>
          <Select id="category_id" name="category_id" value={categoryId} onChange={(e) => setCategoryId(e.target.value)} required>
            <option value="" disabled>Choose…</option>
            {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </Select>
        </div>
        <div className="space-y-1">
          <Label htmlFor="location_id">Location <span className="font-normal text-neutral-600">(optional)</span></Label>
          <Select id="location_id" name="location_id" value={locationId} onChange={(e) => setLocationId(e.target.value)}>
            <option value="">Not a specific place</option>
            {locations.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
          </Select>
        </div>
      </div>

      <SimilarIssues title={title} locationId={locationId} categoryId={categoryId} />

      <fieldset className="space-y-2">
        <legend className="text-sm font-semibold">How urgent is it?</legend>
        {(Object.keys(SEVERITY_LABEL) as Severity[]).map((s) => (
          <label key={s} className="flex min-h-11 cursor-pointer items-center gap-3 rounded-md border border-neutral-300 px-3 py-2 has-[:checked]:border-black has-[:checked]:bg-neutral-50">
            <input type="radio" name="severity" value={s} checked={severity === s} onChange={() => setSeverity(s)} className="size-5 accent-[#FF4F1F]" />
            {SEVERITY_LABEL[s]}
          </label>
        ))}
      </fieldset>

      <div className="space-y-1">
        <Label htmlFor="description">Details <span className="font-normal text-neutral-600">(optional)</span></Label>
        <Textarea id="description" name="description" maxLength={4000} placeholder="Since when? Anything the owner should know?" />
      </div>

      <PhotoInput userId={userId} />

      <div className="rounded-md border border-neutral-300 p-3">
        <label className="flex cursor-pointer items-start gap-3">
          <input type="checkbox" name="is_anonymous" className="mt-1 size-5 accent-[#FF4F1F]" />
          <span>
            <span className="font-semibold">Hide my name from other students</span>
            <span className="block text-sm text-neutral-700">
              Other students will see “Anonymous student”. The owner and the GenSec still see your name, so they can
              handle misuse and so you can confirm the fix.
            </span>
          </span>
        </label>
      </div>

      <div className="rounded-md border-2 border-accent p-3" aria-live="polite">
        <p className="text-sm font-semibold uppercase tracking-wide text-accent-dark">Our promise</p>
        <p className="mt-1 text-lg">
          Owner: <strong>{category ? category.owner_name ?? "GenSec (no owner set)" : "choose a category"}</strong>.
          {" "}Deadline: <strong>{due}</strong>.
        </p>
        <p className="text-sm text-neutral-700">If we miss it, it escalates automatically and shows as overdue on the public scoreboard.</p>
      </div>

      <Button type="submit" size="lg" className="w-full" disabled={pending}>{pending ? "Submitting…" : "Raise issue"}</Button>
    </form>
  );
}
