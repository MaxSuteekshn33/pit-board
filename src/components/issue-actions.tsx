"use client";

import { useActionState, useState } from "react";
import { CheckCircle2, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { FormMessage } from "@/components/page-title";
import { commentIssue, transitionIssue } from "@/app/issues/actions";
import type { IssueStatus } from "@/lib/types";

type Props = {
  issueId: string;
  issueRef: string;
  status: IssueStatus;
  canOwn: boolean;          // owner of the category / issue, or GenSec
  isCounterpart: boolean;   // admin counterpart: comment + start only
  isReporter: boolean;
  highlight?: "yes" | "no";
  compact?: boolean;
};

const ACTIVE: IssueStatus[] = ["open", "in_progress", "reopened"];

function Hidden({ issueId, issueRef, status }: { issueId: string; issueRef: string; status: IssueStatus }) {
  return (
    <>
      <input type="hidden" name="issue_id" value={issueId} />
      <input type="hidden" name="ref" value={issueRef} />
      <input type="hidden" name="status" value={status} />
    </>
  );
}

export function IssueActions({ issueId, issueRef, status, canOwn, isCounterpart, isReporter, highlight, compact }: Props) {
  const [state, act, pending] = useActionState(transitionIssue, undefined);
  const [cState, comment, commenting] = useActionState(commentIssue, undefined);
  const [panel, setPanel] = useState<"resolve" | "decline" | "reopen" | "comment" | null>(highlight === "no" ? "reopen" : null);

  const canStart = (canOwn || isCounterpart) && (status === "open" || status === "reopened");
  const canResolve = canOwn && ACTIVE.includes(status);
  const canDecline = canOwn && ACTIVE.includes(status);
  const canConfirm = isReporter && status === "resolved_pending_confirmation";
  const canComment = (canOwn || isCounterpart || isReporter) && status !== "closed" && status !== "declined";

  if (!canStart && !canResolve && !canConfirm && !canComment) return null;

  return (
    <div className="space-y-3">
      <FormMessage state={state ?? cState} />

      {canConfirm && (
        <div className={compact ? "" : "rounded-lg border-2 border-amber-400 bg-amber-50 p-4"}>
          {!compact && <p className="mb-3 text-lg font-semibold">The owner says this is fixed. Was it?</p>}
          <div className="flex flex-col gap-2 sm:flex-row">
            <form action={act} className="flex-1">
              <Hidden issueId={issueId} issueRef={issueRef} status="closed" />
              <Button type="submit" size="lg" className={`w-full ${highlight === "yes" ? "ring-2 ring-black ring-offset-2" : ""}`} disabled={pending}>
                <CheckCircle2 aria-hidden /> Yes, fixed
              </Button>
            </form>
            <Button type="button" size="lg" variant="outline" className={`flex-1 ${highlight === "no" ? "ring-2 ring-black ring-offset-2" : ""}`}
              onClick={() => setPanel("reopen")} aria-expanded={panel === "reopen"}>
              <RotateCcw aria-hidden /> No, still a problem
            </Button>
          </div>
          {panel === "reopen" && (
            <form action={act} className="mt-3 space-y-2">
              <Hidden issueId={issueId} issueRef={issueRef} status="reopened" />
              <Label htmlFor={`reopen-${issueId}`}>What is still wrong? (optional)</Label>
              <Textarea id={`reopen-${issueId}`} name="note" maxLength={2000} />
              <Button type="submit" variant="dark" disabled={pending}>Reopen with a new deadline</Button>
            </form>
          )}
        </div>
      )}

      {(canStart || canResolve || canDecline) && (
        <div className="flex flex-wrap gap-2">
          {canStart && (
            <form action={act}>
              <Hidden issueId={issueId} issueRef={issueRef} status="in_progress" />
              <Button type="submit" variant="dark" size={compact ? "sm" : "default"} disabled={pending}>Start work</Button>
            </form>
          )}
          {canResolve && (
            <Button type="button" size={compact ? "sm" : "default"} onClick={() => setPanel(panel === "resolve" ? null : "resolve")} aria-expanded={panel === "resolve"}>
              Mark fixed
            </Button>
          )}
          {canDecline && (
            <Button type="button" variant="outline" size={compact ? "sm" : "default"} onClick={() => setPanel(panel === "decline" ? null : "decline")} aria-expanded={panel === "decline"}>
              Decline
            </Button>
          )}
          {canComment && (
            <Button type="button" variant="ghost" size={compact ? "sm" : "default"} onClick={() => setPanel(panel === "comment" ? null : "comment")} aria-expanded={panel === "comment"}>
              Comment
            </Button>
          )}
        </div>
      )}

      {panel === "resolve" && (
        <form action={act} className="space-y-2">
          <Hidden issueId={issueId} issueRef={issueRef} status="resolved_pending_confirmation" />
          <Label htmlFor={`resolve-${issueId}`}>What was done? (shown under “We Did”)</Label>
          <Textarea id={`resolve-${issueId}`} name="note" maxLength={2000} placeholder="e.g. Plumber replaced the valve on 4th floor." />
          <Button type="submit" disabled={pending}>Mark fixed and ask the student to confirm</Button>
        </form>
      )}

      {panel === "decline" && (
        <form action={act} className="space-y-2">
          <Hidden issueId={issueId} issueRef={issueRef} status="declined" />
          <Label htmlFor={`decline-${issueId}`}>Reason (required, shown publicly under “We Couldn&apos;t”)</Label>
          <Textarea id={`decline-${issueId}`} name="note" minLength={10} maxLength={2000} required />
          <Button type="submit" variant="destructive" disabled={pending}>Decline with this reason</Button>
        </form>
      )}

      {(panel === "comment" || (canComment && !compact && !canStart && !canResolve)) && (
        <form action={comment} className="space-y-2">
          <input type="hidden" name="issue_id" value={issueId} />
          <input type="hidden" name="ref" value={issueRef} />
          <Label htmlFor={`comment-${issueId}`}>Add a comment</Label>
          <Textarea id={`comment-${issueId}`} name="message" maxLength={2000} required />
          <Button type="submit" variant="dark" disabled={commenting}>Post comment</Button>
        </form>
      )}
    </div>
  );
}
