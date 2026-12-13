import "server-only";

import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { calibrationRecordColumns, persistedCalibrationSchema, type CalibrationRecord } from "./calibration-record";

export type CalibrationHistoryResult = {
  calibrations: CalibrationRecord[];
  errorMessage: string | null;
};

type HistoryOptions = { from?: string; to?: string; complete?: boolean };

export async function getCalibrationHistory(
  workspaceUnitId?: string, options: HistoryOptions = {},
): Promise<CalibrationHistoryResult> {
  const supabase = await createSupabaseServerClient();
  const calibrations: CalibrationRecord[] = [];
  let cursor: string | undefined;
  do {
    const query = supabase.from("calibrations").select(calibrationRecordColumns).eq("review_state", "released");
    if (workspaceUnitId) query.eq("workspace_unit_id", workspaceUnitId);
    else query.is("workspace_unit_id", null);
    if (options.from) query.gte("execution_date", options.from);
    if (options.to) query.lte("execution_date", options.to);
    if (options.complete) query.order("id").limit(250);
    else query.order("execution_date", { ascending: false });
    if (cursor) query.gt("id", cursor);
    const { data, error } = await query;
    if (error) return { calibrations: [], errorMessage: "Não foi possível carregar o histórico de calibrações." };
    const parsed = z.array(persistedCalibrationSchema).safeParse(data);
    if (!parsed.success) return { calibrations: [], errorMessage: "Os dados de calibração recebidos do banco estão inválidos." };
    calibrations.push(...parsed.data.map((row) => ({ ...row, execution_date: row.execution_date.slice(0, 10) })));
    cursor = options.complete ? parsed.data.at(-1)?.id : undefined;
  } while (cursor);

  if (options.complete) {
    calibrations.sort((a, b) => b.execution_date.localeCompare(a.execution_date)
      || b.created_at.localeCompare(a.created_at) || b.id.localeCompare(a.id));
  }
  return { calibrations, errorMessage: null };
}
