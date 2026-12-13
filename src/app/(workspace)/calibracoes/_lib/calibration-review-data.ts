import "server-only";

import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { calibrationRecordColumns, calibrationReviewStateSchema, persistedCalibrationSchema } from "./calibration-record";

const reviewQueueSchema = z.array(persistedCalibrationSchema.extend({ user_id: z.uuid() }));
const reviewEventsSchema = z.array(z.object({
  id: z.uuid(),
  actor_id: z.uuid(),
  actor_name: z.string(),
  action: z.enum(["submit", "review", "approve", "reject"]),
  from_state: calibrationReviewStateSchema.nullable(),
  to_state: calibrationReviewStateSchema,
  occurred_at: z.string(),
  reason: z.string(),
  calibration: z.object({ execution_date: z.string(), snapshot: z.object({ tag: z.string() }) }),
}));

export type CalibrationReviewQueue = {
  accountId: string;
  items: z.infer<typeof reviewQueueSchema>;
  events: z.infer<typeof reviewEventsSchema>;
  error: boolean;
};

export async function getCalibrationReviewQueue(unitId: string): Promise<CalibrationReviewQueue | null> {
  const supabase = await createSupabaseServerClient();
  const { data: auth, error } = await supabase.auth.getUser();
  if (error || !auth.user) return null;

  const [items, events] = await Promise.all([
    supabase.from("calibrations").select(calibrationRecordColumns + ", user_id")
      .eq("workspace_unit_id", unitId).in("review_state", ["pending_review", "pending_approval"])
      .order("created_at", { ascending: false }).limit(50),
    supabase.from("calibration_review_events")
      .select("id, actor_id, actor_name, action, from_state, to_state, occurred_at, reason, calibration:calibrations!inner(workspace_unit_id, execution_date, snapshot)")
      .eq("calibration.workspace_unit_id", unitId).order("occurred_at", { ascending: false }).limit(40),
  ]);
  const queue = reviewQueueSchema.safeParse(items.data);
  const trail = reviewEventsSchema.safeParse(events.data);
  return {
    accountId: auth.user.id,
    items: queue.success ? queue.data : [],
    events: trail.success ? trail.data : [],
    error: !queue.success || !trail.success || Boolean(items.error || events.error),
  };
}
