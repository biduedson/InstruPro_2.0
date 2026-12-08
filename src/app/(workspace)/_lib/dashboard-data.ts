import "server-only";

import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { CalibrationSummary, Instrument } from "@/types/calibration";

const instrumentSchema = z.object({
  id: z.uuid(),
  tag: z.string(),
  description: z.string(),
  manufacturer: z.string(),
  model: z.string(),
  serial_number: z.string(),
  location: z.string(),
  area: z.string(),
  variable: z.enum(["Pressão", "Temperatura", "Vazão", "Nível"]),
  range_min: z.number(),
  range_max: z.number(),
  unit: z.string(),
  output_signal: z.string(),
  tolerance: z.number(),
  frequency_months: z.number().int(),
  last_calibration: z.string().nullable(),
  next_calibration: z.string().nullable(),
  technician: z.string(),
  last_result: z.string().nullable(),
});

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

export async function getDashboardData(): Promise<DashboardData> {
  const supabase = await createSupabaseServerClient();
  const today = new Date().toISOString().slice(0, 10);

  const [instrumentsResult, calibrationsResult] = await Promise.all([
    supabase
      .from("instruments")
      .select(
        "id, tag, description, manufacturer, model, serial_number, location, area, variable, range_min, range_max, unit, output_signal, tolerance, frequency_months, last_calibration, next_calibration, technician, last_result",
      )
      .order("tag"),
    supabase
      .from("calibrations")
      .select("id, instrument_id, execution_date, result")
      .order("execution_date"),
  ]);

  if (instrumentsResult.error) {
    throw new Error("Não foi possível carregar os instrumentos do dashboard.");
  }

  if (calibrationsResult.error) {
    throw new Error("Não foi possível carregar as calibrações do dashboard.");
  }

  const parsedInstruments = z.array(instrumentSchema).safeParse(instrumentsResult.data);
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
