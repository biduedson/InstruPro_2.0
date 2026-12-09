import "server-only";

import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { CalibrationRecord } from "@/app/_actions/calibration-actions";

const calibrationRowSchema = z.object({
  id: z.uuid(),
  instrument_id: z.uuid(),
  certificate_number: z.string(),
  execution_date: z.string(),
  technician: z.string(),
  company: z.string(),
  client: z.string(),
  standard: z.string(),
  traceability: z.string(),
  procedure: z.string(),
  ambient_temperature: z.string(),
  humidity: z.string(),
  observations: z.string(),
  snapshot: z.unknown(),
  points: z.unknown(),
  result: z.string(),
  max_error: z.number(),
  created_at: z.string(),
});

export type CalibrationHistoryResult = {
  calibrations: CalibrationRecord[];
  errorMessage: string | null;
};

export async function getCalibrationHistory(): Promise<CalibrationHistoryResult> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("calibrations")
    .select("id, instrument_id, certificate_number, execution_date, technician, company, client, standard, traceability, procedure, ambient_temperature, humidity, observations, snapshot, points, result, max_error, created_at")
    .order("execution_date", { ascending: false });

  if (error) {
    return { calibrations: [], errorMessage: "Não foi possível carregar o histórico de calibrações." };
  }

  const parsed = z.array(calibrationRowSchema).safeParse(data);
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
