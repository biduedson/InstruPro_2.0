import { getOperationalDate } from "@/lib/operational-date";
import "server-only";

import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { CalibrationSummary, Instrument } from "@/types/calibration";

import { instrumentRowSchema, instrumentSelectColumns } from "../instrumentos/_lib/instrument-data";

const calibrationSchema = z.object({
  id: z.uuid(),
  instrument_id: z.uuid(),
  execution_date: z.string(),
  result: z.string(),
});

export type DashboardData = {
  instruments: Instrument[];
  calibrations: CalibrationSummary[];
  calibrationCount: number;
  today: string;
};

export async function getDashboardData(workspaceUnitId?: string): Promise<DashboardData> {
  const supabase = await createSupabaseServerClient();
  const today = getOperationalDate();

  const instruments = supabase.from("instruments").select(instrumentSelectColumns).order("tag");
  const calibrations = supabase.from("calibrations").select("id, instrument_id, execution_date, result").order("execution_date");
  const [instrumentsResult, calibrationsResult] = await Promise.all(workspaceUnitId
    ? [instruments.eq("workspace_unit_id", workspaceUnitId), calibrations.eq("workspace_unit_id", workspaceUnitId)]
    : [instruments.is("workspace_unit_id", null), calibrations.is("workspace_unit_id", null)]);

  if (instrumentsResult.error) {
    throw new Error("Não foi possível carregar os instrumentos do dashboard.");
  }

  if (calibrationsResult.error) {
    throw new Error("Não foi possível carregar as calibrações do dashboard.");
  }

  const parsedInstruments = z.array(instrumentRowSchema).safeParse(instrumentsResult.data);
  const parsedCalibrations = z.array(calibrationSchema).safeParse(calibrationsResult.data);

  if (!parsedInstruments.success || !parsedCalibrations.success) {
    throw new Error("Os dados do dashboard recebidos do banco estão inválidos.");
  }

  return {
    instruments: parsedInstruments.data.map((instrument) => ({
      ...instrument,
      last_calibration: instrument.last_calibration?.slice(0, 10) ?? null,
      next_calibration: instrument.next_calibration?.slice(0, 10) ?? null,
    })),
    calibrations: parsedCalibrations.data.map((calibration) => ({
      ...calibration,
      execution_date: calibration.execution_date.slice(0, 10),
    })),
    calibrationCount: parsedCalibrations.data.length,
    today,
  };
}
