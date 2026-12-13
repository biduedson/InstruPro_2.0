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
  state: z.enum(["open", "closed"]),
  containment: z.string(),
  root_cause: z.string(),
  corrective_action: z.string(),
  preventive_action: z.string(),
  treatment_responsible: z.string(),
  treatment_due_on: z.iso.date().nullable(),
  treatment_completed_on: z.iso.date().nullable(),
  treatment_evidence: z.string(),
  evidence_url: z.url().refine((link) => /^https?:\/\//.test(link)).nullable(),
  treated_at: z.iso.datetime({ offset: true }).nullable(),
  verification_notes: z.string().nullable(),
  verification_calibration_id: z.uuid().nullable(),
  verified_at: z.iso.datetime({ offset: true }).nullable(),
});

export type InstrumentNonconformity = z.infer<typeof nonconformitySchema>;

export async function getNonconformities(unitId: string, state: "open" | "closed", instrumentId?: string): Promise<InstrumentNonconformity[] | null> {
  const supabase = await createSupabaseServerClient();
  const query = supabase.from("instrument_nonconformities").select(
    "id, calibration_id, previous_calibration_id, instrument_id, instrument_tag, impact_from, impact_until, affected_products, affected_processes, affected_area, affected_responsible, assessed_at, version, state, containment, root_cause, corrective_action, preventive_action, treatment_responsible, treatment_due_on, treatment_completed_on, treatment_evidence, evidence_url, treated_at, verification_notes, verification_calibration_id, verified_at",
  ).eq("workspace_unit_id", unitId).eq("state", state).order("opened_at", { ascending: false });
  const { data, error } = await (instrumentId ? query.eq("instrument_id", instrumentId) : query);
  const result = z.array(nonconformitySchema).safeParse(data);
  return !error && result.success ? result.data : null;
}
