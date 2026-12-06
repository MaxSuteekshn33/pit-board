"use client";

import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input, Textarea } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { FormMessage } from "@/components/page-title";
import { createIdea } from "../actions";

export function IdeaForm() {
  const [state, action, pending] = useActionState(createIdea, undefined);
  const [money, setMoney] = useState(false);
  return (
    <form action={action} className="space-y-5">
      <FormMessage state={state} />
      <div className="space-y-1">
        <Label htmlFor="title">Title</Label>
        <Input id="title" name="title" maxLength={140} required placeholder="e.g. Keep one mess counter open till 1 am" />
      </div>
      <div className="space-y-1">
        <Label htmlFor="problem">1. What is the problem?</Label>
        <Textarea id="problem" name="problem" maxLength={2000} required />
      </div>
      <div className="space-y-1">
        <Label htmlFor="proposed_change">2. What should change?</Label>
        <Textarea id="proposed_change" name="proposed_change" maxLength={2000} required />
      </div>
      <div className="space-y-1">
        <Label htmlFor="who_benefits">3. Who benefits?</Label>
        <Textarea id="who_benefits" name="who_benefits" maxLength={1000} required className="min-h-16" />
      </div>
      <label className="flex cursor-pointer items-center gap-3">
        <input type="checkbox" name="needs_money" checked={money} onChange={(e) => setMoney(e.target.checked)} className="size-5 accent-[#FF4F1F]" />
        This needs money
      </label>
      {money && (
        <div className="space-y-1">
          <Label htmlFor="estimated_cost">Rough cost (Rs)</Label>
          <Input id="estimated_cost" name="estimated_cost" type="number" min={1} step={1} inputMode="numeric" required />
          <p className="text-sm text-neutral-700">Ideas that need money can go to the next Campus Fund vote.</p>
        </div>
      )}
      <Button type="submit" size="lg" className="w-full" disabled={pending}>{pending ? "Posting…" : "Post idea"}</Button>
    </form>
  );
}
