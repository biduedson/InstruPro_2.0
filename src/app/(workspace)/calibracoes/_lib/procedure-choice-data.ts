import "server-only";

import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { procedureChoiceSchema, type ProcedureChoice } from "./procedure-choice";

export async function getProcedureChoices(id?: string): Promise<ProcedureChoice[] | null> {
  const supabase = await createSupabaseServerClient();
  const choices = supabase.from("calibration_procedure_revisions")
    .select("id, revision, title, quantity, unit, range_min, range_max, measurement_plan, procedure:calibration_procedures!calibration_procedure_revisions_owner_fkey!inner(code)")
    .not("published_at", "is", null)
    .not("measurement_plan", "is", null)
    .order("published_at", { ascending: false })
    .order("id");
  const { data, error } = await (id ? choices.eq("id", id) : choices);
  if (error) return null;
  const parsed = z.array(procedureChoiceSchema).safeParse(data);
  return parsed.success ? parsed.data : null;
}
