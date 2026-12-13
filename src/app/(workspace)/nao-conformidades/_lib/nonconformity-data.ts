import "server-only";

import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const nonconformitySchema = z.object({
  id: z.uuid(),
  calibration_id: z.uuid(),
  previous_calibration_id: z.uuid().nullable(),
  instrument_id: z.uuid(),
  instrument_tag: z.string(),
  impact_from: z.iso.date().nullable(),
  impact_until: z.iso.date(),
  affected_products: z.string(),
  affected_processes: z.string(),
  affected_area: z.string(),
  affected_responsible: z.string(),
  assessed_at: z.iso.datetime({ offset: true }).nullable(),
  version: z.number().int().positive(),
});

export type InstrumentNonconformity = z.infer<typeof nonconformitySchema>;

export async function getOpenNonconformities(unitId: string, instrumentId?: string): Promise<InstrumentNonconformity[] | null> {
  const supabase = await createSupabaseServerClient();
  const query = supabase.from("instrument_nonconformities").select(
    "id, calibration_id, previous_calibration_id, instrument_id, instrument_tag, impact_from, impact_until, affected_products, affected_processes, affected_area, affected_responsible, assessed_at, version",
  ).eq("workspace_unit_id", unitId).eq("state", "open").order("opened_at", { ascending: false });
  const { data, error } = await (instrumentId ? query.eq("instrument_id", instrumentId) : query);
  const result = z.array(nonconformitySchema).safeParse(data);
  return !error && result.success ? result.data : null;
}
