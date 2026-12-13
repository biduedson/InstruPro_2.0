import "server-only";

import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { calibrationRecordColumns, persistedCalibrationSchema, type CalibrationRecord } from "./calibration-record";

export type CalibrationHistoryResult = {
  calibrations: CalibrationRecord[];
  errorMessage: string | null;
};

export async function getCalibrationHistory(workspaceUnitId?: string): Promise<CalibrationHistoryResult> {
  const supabase = await createSupabaseServerClient();
  const history = supabase
    .from("calibrations")
    .select(calibrationRecordColumns)
    .eq("review_state", "released")
    .order("execution_date", { ascending: false });
  const { data, error } = await (workspaceUnitId
    ? history.eq("workspace_unit_id", workspaceUnitId)
    : history.is("workspace_unit_id", null));

  if (error) {
    return { calibrations: [], errorMessage: "Não foi possível carregar o histórico de calibrações." };
  }

  const parsed = z.array(persistedCalibrationSchema).safeParse(data);
  if (!parsed.success) {
    return { calibrations: [], errorMessage: "Os dados de calibração recebidos do banco estão inválidos." };
  }

  return {
    calibrations: parsed.data.map((row) => ({
      ...row,
      execution_date: row.execution_date.slice(0, 10),
    })),
    errorMessage: null,
  };
}
