import "server-only";

import { z } from "zod";
import { getOperationalDate } from "@/lib/operational-date";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const count = z.number().int().nonnegative();
const insightsSchema = z.object({
  released: count,
  failed: count,
  breakdown: z.array(z.object({
    kind: z.enum(["model", "manufacturer", "area"]),
    label: z.string().nullable(),
    total: count,
    failed: count,
  })),
  recurrences: z.array(z.object({
    instrument_id: z.uuid(),
    tag: z.string(),
    total: count,
    last_failure: z.iso.date(),
  })),
  drift_total: count,
  drift: z.array(z.object({
    calibration_id: z.uuid(),
    previous_calibration_id: z.uuid(),
    tag: z.string().nullable(),
    current_date: z.iso.date(),
    previous_date: z.iso.date(),
    unit: z.string(),
    reference: z.number(),
    cycle: z.enum(["Ascendente", "Descendente"]),
    previous_error: z.number(),
    current_error: z.number(),
    delta: z.number(),
    comparable_points: count,
  })),
});

export type NonconformityInsights = z.infer<typeof insightsSchema>;
export type InsightsPeriod = { start: string; end: string };

export function defaultInsightsPeriod(): InsightsPeriod {
  const end = getOperationalDate();
  const firstMonth = new Date(end + "T00:00:00Z");
  firstMonth.setUTCDate(1);
  firstMonth.setUTCMonth(firstMonth.getUTCMonth() - 11);
  return { start: firstMonth.toISOString().slice(0, 10), end };
}

export function isValidInsightsPeriod(period: InsightsPeriod): boolean {
  const date = z.iso.date();
  return date.safeParse(period.start).success && date.safeParse(period.end).success
    && period.start >= "0001-01-01" && period.start <= period.end;
}

export async function getNonconformityInsights(
  unitId: string, period: InsightsPeriod, instrumentId?: string,
): Promise<NonconformityInsights | null> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("get_nonconformity_insights", {
    target_unit: unitId, starts_on: period.start, ends_on: period.end, target_instrument: instrumentId ?? null,
  });
  const result = insightsSchema.safeParse(data);
  return !error && result.success ? result.data : null;
}
