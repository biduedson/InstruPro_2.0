import "server-only";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { procedureSchema, procedureSummarySchema, type CalibrationProcedure, type ProcedureSummary } from "./procedure-schema";

export async function getCalibrationProcedures(): Promise<ProcedureSummary[] | null> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.from("calibration_procedures")
    .select("id, code, revisions:calibration_procedure_revisions(revision, title, published_at)")
    .order("code").order("revision", { referencedTable: "revisions", ascending: false })
    .limit(1, { referencedTable: "revisions" });
  if (error) return null;
  const parsed = z.array(procedureSummarySchema).safeParse(data);
  return parsed.success ? parsed.data : null;
}

export async function getCalibrationProcedure(id: string): Promise<CalibrationProcedure | null> {
  if (!z.uuid().safeParse(id).success) return null;
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.from("calibration_procedures")
    .select("id, code, revisions:calibration_procedure_revisions(id, revision, title, quantity, unit, range_min, range_max, method, acceptance_criteria, responsible, created_by, updated_at, published_at, published_by, measurement_plan, uncertainty_budget)")
    .eq("id", id).order("revision", { referencedTable: "revisions", ascending: false }).maybeSingle();
  if (error) throw new Error("Não foi possível carregar o procedimento.");
  return data ? procedureSchema.parse(data) : null;
}
