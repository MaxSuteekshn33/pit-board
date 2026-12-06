"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { FormMessage } from "@/components/page-title";
import { BATCHES, HOSTELS } from "@/lib/format";
import type { Profile } from "@/lib/types";
import { saveProfile } from "./actions";

export function ProfileForm({ profile, next }: { profile: Profile; next: string }) {
  const [state, action, pending] = useActionState(saveProfile, undefined);
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="next" value={next} />
      <FormMessage state={state} />
      <div className="space-y-1">
        <Label htmlFor="full_name">Full name</Label>
        <Input id="full_name" name="full_name" defaultValue={profile.full_name ?? ""} autoComplete="name" required />
      </div>
      <div className="space-y-1">
        <Label htmlFor="batch">Batch</Label>
        <Select id="batch" name="batch" defaultValue={profile.batch ?? ""} required>
          <option value="" disabled>Choose…</option>
          {BATCHES.map((b) => <option key={b}>{b}</option>)}
        </Select>
      </div>
      <div className="space-y-1">
        <Label htmlFor="hostel">Hostel</Label>
        <Select id="hostel" name="hostel" defaultValue={profile.hostel ?? ""} required>
          <option value="" disabled>Choose…</option>
          {HOSTELS.map((h) => <option key={h}>{h}</option>)}
        </Select>
      </div>
      <div className="space-y-1">
        <Label htmlFor="room">Room number <span className="font-normal text-neutral-600">(optional)</span></Label>
        <Input id="room" name="room" defaultValue={profile.room ?? ""} maxLength={20} />
      </div>
      <div className="space-y-1">
        <Label htmlFor="phone">Phone <span className="font-normal text-neutral-600">(optional, only owners and GenSec see it)</span></Label>
        <Input id="phone" name="phone" type="tel" inputMode="tel" autoComplete="tel" defaultValue={profile.phone ?? ""} maxLength={20} />
      </div>
      <Button type="submit" className="w-full" disabled={pending}>{pending ? "Saving…" : "Save and continue"}</Button>
    </form>
  );
}
