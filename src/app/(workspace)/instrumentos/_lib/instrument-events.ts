import "server-only";

import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const valueSchema = z.union([z.string(), z.number(), z.null()]);
const eventSchema = z.object({
  id: z.uuid(),
  actor_id: z.uuid().nullable(),
  actor_name: z.string().nullable(),
  kind: z.enum(["created", "moved", "replaced", "range_changed", "state_changed", "maintenance", "updated", "deleted", "transferred"]),
  changes: z.array(z.object({ field: z.string(), before: valueSchema, after: valueSchema })),
  note: z.string().nullable(),
  occurred_at: z.iso.datetime({ offset: true }),
});

export type InstrumentEvent = z.infer<typeof eventSchema>;

export async function getInstrumentEvents(id: string): Promise<InstrumentEvent[] | null> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.from("instrument_events")
    .select("id, actor_id, actor_name, kind, changes, note, occurred_at")
    .eq("instrument_id", id)
    .order("occurred_at", { ascending: false })
    .order("id", { ascending: false });
  if (error) return null;
  const parsed = z.array(eventSchema).safeParse(data);
  return parsed.success ? parsed.data : null;
}
