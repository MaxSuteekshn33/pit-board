"use client";

import { useState, useTransition } from "react";
import { DndContext, KeyboardSensor, PointerSensor, TouchSensor, closestCenter, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { ArrowDown, ArrowUp, GripVertical } from "lucide-react";
import { Button } from "@/components/ui/button";
import { FormMessage } from "@/components/page-title";
import { formatRupees } from "@/lib/format";
import type { ActionState, FundProposal } from "@/lib/types";
import { saveBallot } from "../actions";

function Row({ p, index, total, move }: { p: FundProposal; index: number; total: number; move: (from: number, to: number) => void }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: p.id });
  return (
    <li ref={setNodeRef} style={{ transform: CSS.Transform.toString(transform), transition }}
      className={`flex items-center gap-2 rounded-lg border bg-white p-3 ${isDragging ? "z-10 border-black shadow-lg" : "border-neutral-300"}`}>
      <button type="button" {...attributes} {...listeners} className="flex size-11 shrink-0 cursor-grab touch-none items-center justify-center rounded-md hover:bg-neutral-100" aria-label={`Drag to reorder ${p.title}`}>
        <GripVertical className="size-5" aria-hidden />
      </button>
      <span className="w-8 shrink-0 text-center text-xl font-bold tabular-nums" aria-hidden>{index + 1}</span>
      <span className="min-w-0 flex-1">
        <span className="block font-semibold">{p.title}</span>
        <span className="text-sm text-neutral-700">{formatRupees(p.cost)} · {total - index} points</span>
      </span>
      <span className="flex flex-col">
        <button type="button" onClick={() => move(index, index - 1)} disabled={index === 0} className="rounded p-2 hover:bg-neutral-100 disabled:opacity-30" aria-label={`Move ${p.title} up`}><ArrowUp className="size-4" /></button>
        <button type="button" onClick={() => move(index, index + 1)} disabled={index === total - 1} className="rounded p-2 hover:bg-neutral-100 disabled:opacity-30" aria-label={`Move ${p.title} down`}><ArrowDown className="size-4" /></button>
      </span>
    </li>
  );
}

export function Ballot({ roundId, proposals, initial }: { roundId: string; proposals: FundProposal[]; initial: string[] | null }) {
  const byId = new Map(proposals.map((p) => [p.id, p]));
  const start = initial?.length === proposals.length && initial.every((id) => byId.has(id)) ? initial : proposals.map((p) => p.id);
  const [order, setOrder] = useState<string[]>(start);
  const [state, setState] = useState<ActionState>(undefined);
  const [pending, startTransition] = useTransition();
  const [live, setLive] = useState("");

  const sensors = useSensors(
    useSensor(PointerSensor),
    useSensor(TouchSensor, { activationConstraint: { delay: 150, tolerance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const move = (from: number, to: number) => {
    if (to < 0 || to >= order.length) return;
    setOrder((o) => arrayMove(o, from, to));
    setLive(`${byId.get(order[from])?.title} moved to rank ${to + 1}`);
  };
  const onDragEnd = (e: DragEndEvent) => {
    if (e.over && e.active.id !== e.over.id) move(order.indexOf(String(e.active.id)), order.indexOf(String(e.over.id)));
  };

  return (
    <div className="space-y-4">
      <p className="text-neutral-700">Drag (or use the arrows) so your favourite is on top. With {order.length} proposals, rank 1 gets {order.length} points, rank 2 gets {order.length - 1}, and so on.</p>
      <p className="sr-only" aria-live="assertive">{live}</p>
      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
        <SortableContext items={order} strategy={verticalListSortingStrategy}>
          <ol className="space-y-2">
            {order.map((id, i) => <Row key={id} p={byId.get(id)!} index={i} total={order.length} move={move} />)}
          </ol>
        </SortableContext>
      </DndContext>
      <FormMessage state={state} />
      <Button size="lg" className="w-full" disabled={pending} onClick={() => startTransition(async () => setState(await saveBallot(roundId, order)))}>
        {pending ? "Saving…" : initial ? "Update my ballot" : "Submit my ballot"}
      </Button>
    </div>
  );
}
