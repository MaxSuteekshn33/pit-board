"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Select, Textarea } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { FormMessage } from "@/components/page-title";
import { decideIdea, sendIdeaToFund } from "../actions";

export function CouncilPanel({ ideaId, canSendToFund, rounds }: { ideaId: string; canSendToFund: boolean; rounds: { id: string; name: string }[] }) {
  const [dState, decide, deciding] = useActionState(decideIdea, undefined);
  const [fState, send, sending] = useActionState(sendIdeaToFund, undefined);
  return (
    <section className="space-y-6 rounded-lg border-2 border-black p-4">
      <h2 className="text-lg font-semibold">Council decision</h2>
      <form action={decide} className="space-y-3">
        <FormMessage state={dState} />
        <input type="hidden" name="idea_id" value={ideaId} />
        <div className="space-y-1">
          <Label htmlFor="status">Decision</Label>
          <Select id="status" name="status" defaultValue="accepted">
            <option value="accepted">Accepted</option>
            <option value="in_progress">In progress</option>
            <option value="done">Done</option>
            <option value="declined">Declined</option>
          </Select>
        </div>
        <div className="space-y-1">
          <Label htmlFor="note">Note to students (required; shown publicly)</Label>
          <Textarea id="note" name="note" minLength={10} required />
        </div>
        <Button type="submit" variant="dark" disabled={deciding}>Post decision</Button>
      </form>
      {canSendToFund && (
        <form action={send} className="space-y-3 border-t border-neutral-200 pt-4">
          <FormMessage state={fState} />
          <input type="hidden" name="idea_id" value={ideaId} />
          <Label htmlFor="round_id">Send to a Campus Fund round</Label>
          {rounds.length ? (
            <div className="flex flex-wrap gap-2">
              <Select id="round_id" name="round_id" className="max-w-xs">{rounds.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</Select>
              <Button type="submit" disabled={sending}>Send to Campus Fund</Button>
            </div>
          ) : <p className="text-sm text-neutral-700">No round is taking proposals. Create one in Admin → Campus Fund.</p>}
        </form>
      )}
    </section>
  );
}
