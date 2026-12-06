"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import { Star } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Select, Textarea } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PhotoInput } from "@/components/photo-input";
import { CHIPS, quickOutcome } from "@/lib/quick";
import type { Category, Location } from "@/lib/types";
import { submitQuick, type QuickState } from "./actions";

export function QuickForm({ location, categories, suggestedCategoryId, userId }: {
  location: Location; categories: Category[]; suggestedCategoryId: string; userId: string;
}) {
  const [state, action, pending] = useActionState<QuickState, FormData>(submitQuick, undefined);
  const [rating, setRating] = useState(0);
  const [chips, setChips] = useState<string[]>([]);
  const [note, setNote] = useState("");

  if (state?.done) {
    return (
      <div role="status" className="space-y-4 rounded-lg border-2 border-green-500 bg-green-50 p-5 text-lg">
        {state.done === "issue" && (
          <p>Raised as <Link className="font-bold underline" href={`/issues/${state.ref}`}>{state.ref}</Link>. The owner has been notified and the clock is running.</p>
        )}
        {state.done === "rating" && <p>Thanks! Your rating for {location.name} is saved.</p>}
        {state.done === "already_rated" && <p>You already rated {location.name} today. Thanks!</p>}
        <Link href="/" className="inline-block underline">Done</Link>
      </div>
    );
  }

  const outcome = rating ? quickOutcome(rating, chips, note) : null;
  const toggle = (c: string) => setChips((cs) => (cs.includes(c) ? cs.filter((x) => x !== c) : [...cs, c]));

  return (
    <form action={action} className="space-y-5">
      <input type="hidden" name="code" value={location.code} />
      {state?.error && <p role="alert" className="rounded-md border border-red-300 bg-red-50 px-3 py-2 font-medium text-red-800">{state.error}</p>}

      <fieldset>
        <legend className="mb-2 font-semibold">How is it right now?</legend>
        <div className="flex gap-1" role="radiogroup" aria-label="Rating, 1 to 5 stars">
          {[1, 2, 3, 4, 5].map((n) => (
            <label key={n} className="cursor-pointer rounded-md p-1 focus-within:ring-2 focus-within:ring-accent">
              <input type="radio" name="rating" value={n} className="sr-only" checked={rating === n} onChange={() => setRating(n)} />
              <Star aria-hidden className={`size-11 ${n <= rating ? "fill-accent stroke-accent" : "stroke-neutral-400"}`} />
              <span className="sr-only">{n} star{n > 1 ? "s" : ""}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset>
        <legend className="mb-2 font-semibold">Anything wrong? <span className="font-normal text-neutral-600">Tick all that apply</span></legend>
        <div className="flex flex-wrap gap-2">
          {CHIPS[location.type].map((c) => (
            <label key={c} className={`flex min-h-11 cursor-pointer items-center rounded-full border px-4 font-medium focus-within:ring-2 focus-within:ring-accent ${chips.includes(c) ? "border-black bg-black text-white" : "border-neutral-300"}`}>
              <input type="checkbox" name="chips" value={c} className="sr-only" checked={chips.includes(c)} onChange={() => toggle(c)} />
              {chips.includes(c) ? "✓ " : ""}{c}
            </label>
          ))}
        </div>
      </fieldset>

      <div className="space-y-1">
        <Label htmlFor="note">Note <span className="font-normal text-neutral-600">(optional)</span></Label>
        <Textarea id="note" name="note" value={note} onChange={(e) => setNote(e.target.value)} maxLength={2000} className="min-h-16" />
      </div>

      {outcome === "issue" && (
        <div className="space-y-4 rounded-md border border-neutral-300 p-3">
          <div className="space-y-1">
            <Label htmlFor="category_id">Category</Label>
            <Select id="category_id" name="category_id" defaultValue={suggestedCategoryId}>
              {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </Select>
          </div>
          <PhotoInput userId={userId} />
          <label className="flex cursor-pointer items-start gap-3">
            <input type="checkbox" name="is_anonymous" className="mt-1 size-5 accent-[#FF4F1F]" />
            <span>Hide my name from other students <span className="block text-sm text-neutral-700">The owner and GenSec still see it.</span></span>
          </label>
        </div>
      )}
      {outcome !== "issue" && <input type="hidden" name="category_id" value={suggestedCategoryId} />}

      <Button type="submit" size="lg" className="w-full" disabled={pending || !rating}>
        {pending ? "Sending…" : outcome === "issue" ? "Report problem" : outcome === "need_detail" ? "Tell us what is wrong" : "Send rating"}
      </Button>
    </form>
  );
}
