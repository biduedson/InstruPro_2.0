import "server-only";

import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const instrumentCalibrationPageSize = 10;
const calibrationSchema = z.object({
  id: z.uuid(), certificate_number: z.string(), execution_date: z.iso.date(), result: z.string(),
});
export type InstrumentCalibration = z.infer<typeof calibrationSchema>;

export async function getInstrumentCalibrationHistory(
  instrumentId: string, unitId: string | null, page: number,
): Promise<{ items: InstrumentCalibration[]; total: number } | null> {
  const supabase = await createSupabaseServerClient();
  const first = (page - 1) * instrumentCalibrationPageSize;
  const query = supabase.from("calibrations").select("id, certificate_number, execution_date, result", { count: "exact" })
    .eq("instrument_id", instrumentId).eq("review_state", "released")
    .order("execution_date", { ascending: false }).order("created_at", { ascending: false }).order("id", { ascending: false })
    .range(first, first + instrumentCalibrationPageSize - 1);
  const result = await (unitId ? query.eq("workspace_unit_id", unitId) : query.is("workspace_unit_id", null));
  if (result.error?.code === "PGRST103" && page > 1) return { items: [], total: result.count ?? 0 };
  const parsed = z.array(calibrationSchema).safeParse(result.data);
  return !result.error && parsed.success ? { items: parsed.data, total: result.count ?? 0 } : null;
}
