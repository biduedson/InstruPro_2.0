"use server";

import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { calibrationInputSchema } from "@/app/(workspace)/calibracoes/_lib/calibration-schema";

const persistedCalibrationSchema = z.object({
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

export type CalibrationRecord = z.infer<typeof persistedCalibrationSchema>;

export type CalibrationActionResult =
  | { status: "success"; calibration: CalibrationRecord }
  | { status: "error"; message: string };

function friendlyError(message: string, code: string | undefined): string {
  if (code === "23505") return "O certificado gerado já existe. Tente registrar novamente.";
  if (code === "23503") return "O instrumento não foi encontrado ou não pertence à sua conta.";
  if (message.includes("Dados de calibração inválidos")) return "Os dados de calibração não passaram pela validação do banco.";
  if (message.includes("Medição inválida") || message.includes("Pontos padrão")) {
    return "As medições devem conter os cinco pontos ascendentes e descendentes de cada fase.";
  }
  if (message.includes("Medição não finita")) return "As medições precisam conter valores numéricos finitos.";
  if (message.includes("ao menos cinco pontos")) return "Informe os cinco pontos de cada ciclo antes de salvar.";
  return "Não foi possível registrar a calibração. Revise os dados e tente novamente.";
}

export async function createCalibration(input: unknown): Promise<CalibrationActionResult> {
  const parsed = calibrationInputSchema.safeParse(input);
  if (!parsed.success) {
    return {
      status: "error",
      message: parsed.error.issues[0]?.message ?? "Dados de calibração inválidos.",
    };
  }

  const supabase = await createSupabaseServerClient();
  const { data: userData, error: authError } = await supabase.auth.getUser();
  if (authError || !userData.user) {
    return { status: "error", message: "Sua sessão expirou. Entre novamente." };
  }

  const { data, error } = await supabase
    .from("calibrations")
    .insert({
      instrument_id: parsed.data.instrument_id,
      certificate_number: `IP-${parsed.data.execution_date.slice(0, 4)}-${crypto.randomUUID().slice(0, 8).toUpperCase()}`,
      execution_date: parsed.data.execution_date,
      technician: parsed.data.technician,
      company: parsed.data.company,
      client: parsed.data.client,
      standard: parsed.data.standard,
      traceability: parsed.data.traceability,
      procedure: parsed.data.procedure,
      ambient_temperature: parsed.data.ambient_temperature,
      humidity: parsed.data.humidity,
      observations: parsed.data.observations,
      points: parsed.data.points,
    })
    .select("id, instrument_id, certificate_number, execution_date, technician, company, client, standard, traceability, procedure, ambient_temperature, humidity, observations, snapshot, points, result, max_error, created_at")
    .single();

  if (error) {
    return { status: "error", message: friendlyError(error.message, error.code) };
  }

  const record = persistedCalibrationSchema.safeParse(data);
  if (!record.success) {
    return { status: "error", message: "O registro recebido do banco está inválido." };
  }

  return {
    status: "success",
    calibration: {
      ...record.data,
      execution_date: record.data.execution_date.slice(0, 10),
    },
  };
}
