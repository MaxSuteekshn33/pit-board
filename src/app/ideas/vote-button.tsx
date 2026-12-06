"use client";

import { useOptimistic, useTransition } from "react";
import { ThumbsUp } from "lucide-react";
import { toggleVote } from "./actions";

export function VoteButton({ ideaId, voted, votes, threshold, open }: { ideaId: string; voted: boolean; votes: number; threshold: number; open: boolean }) {
  const [pending, start] = useTransition();
  const [state, setState] = useOptimistic({ voted, votes });
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2 text-sm">
        <span className="tabular-nums font-semibold">{state.votes} / {threshold} votes to reach council review</span>
      </div>
      <div className="h-2.5 rounded bg-neutral-200" role="progressbar" aria-valuemin={0} aria-valuemax={threshold} aria-valuenow={state.votes} aria-label="Votes towards council review">
        <div className="h-2.5 rounded bg-accent" style={{ width: `${Math.min(100, (state.votes / threshold) * 100)}%` }} />
      </div>
      {open && (
        <button type="button" disabled={pending} aria-pressed={state.voted}
          onClick={() => start(async () => {
            setState({ voted: !state.voted, votes: state.votes + (state.voted ? -1 : 1) });
            await toggleVote(ideaId, !state.voted);
          })}
          className={`inline-flex min-h-11 items-center gap-2 rounded-md border px-4 font-semibold ${state.voted ? "border-black bg-black text-white" : "border-neutral-400 hover:bg-neutral-50"}`}>
          <ThumbsUp className="size-4" aria-hidden /> {state.voted ? "Voted (tap to undo)" : "Upvote"}
        </button>
      )}
    </div>
  );
}
