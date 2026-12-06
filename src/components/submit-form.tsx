"use client";

import { useActionState } from "react";
import { FormMessage } from "@/components/page-title";
import type { ActionState } from "@/lib/types";

/** Small wrapper so server-rendered admin forms can show the action's result. */
export function ActionForm({ action, children, className }: {
  action: (prev: ActionState, fd: FormData) => Promise<ActionState>;
  children: React.ReactNode;
  className?: string;
}) {
  const [state, formAction, pending] = useActionState(action, undefined);
  return (
    <form action={formAction} className={className} aria-busy={pending}>
      <fieldset disabled={pending} className="contents">{children}</fieldset>
      <div className="basis-full"><FormMessage state={state} /></div>
    </form>
  );
}
