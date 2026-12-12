import { z } from "zod";
import {
  CALIBRATION_VARIABLES,
  INSTRUMENT_CRITICALITIES,
  INSTRUMENT_OPERATIONAL_STATUSES,
} from "@/types/calibration";

export const INSTRUMENT_VARIABLES = CALIBRATION_VARIABLES;

export const UNIT_SUGGESTIONS = {
  "Pressão": ["Pa", "kPa", "MPa", "bar", "mbar", "psi"],
  "Temperatura": ["°C", "°F", "K"],
  "Vazão": ["m³/h", "L/min", "L/s", "kg/h"],
  "Nível": ["mm", "cm", "m", "%"],
  "Tensão elétrica": ["V", "mV", "µV", "kV"],
  "Corrente elétrica": ["A", "mA", "µA"],
  "Resistência elétrica": ["Ω", "mΩ", "kΩ", "MΩ"],
} satisfies Record<(typeof INSTRUMENT_VARIABLES)[number], readonly string[]>;

export const OUTPUT_SIGNAL_SUGGESTIONS = ["4–20 mA", "0–20 mA", "0–10 V", "1–5 V", "Digital", "Sem sinal"];

export type InstrumentVariable = (typeof INSTRUMENT_VARIABLES)[number];

export const instrumentRegistrySchema = z.object({
  kks: z.string().trim().min(1).max(120).nullable(),
  plant: z.string().trim().min(1).max(120).nullable(),
  resolution: z.number().finite().positive("A resolução deve ser maior que zero.").nullable(),
  criticality: z.enum(INSTRUMENT_CRITICALITIES).nullable(),
  responsible: z.string().trim().min(1).max(120).nullable(),
  operational_status: z.enum(INSTRUMENT_OPERATIONAL_STATUSES).nullable(),
});

export const instrumentInputSchema = instrumentRegistrySchema.partial().extend({
  tag: z.string().trim().min(1, "Informe a tag do instrumento."),
  description: z.string().trim().min(1, "Informe a descrição."),
  manufacturer: z.string().trim().default(""),
  model: z.string().trim().default(""),
  serial_number: z.string().trim().default(""),
  location: z.string().trim().default(""),
  area: z.string().trim().min(1, "Informe a área."),
  variable: z.enum(INSTRUMENT_VARIABLES),
  range_min: z.number().finite(),
  range_max: z.number().finite(),
  unit: z.string().trim().min(1, "Informe a unidade."),
  output_signal: z.string().trim().default("4–20 mA"),
  tolerance: z.coerce.number().positive("A tolerância deve ser maior que zero."),
  frequency_months: z.coerce
    .number()
    .int("Informe meses inteiros.")
    .min(1)
    .max(120),
  technician: z.string().trim().default(""),
  last_calibration: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional()
    .or(z.literal("")),
  next_calibration: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional()
    .or(z.literal("")),
}).refine((value) => value.range_max > value.range_min, {
  message: "A faixa máxima deve ser maior que a mínima.",
  path: ["range_max"],
});

export type InstrumentInput = z.infer<typeof instrumentInputSchema>;

export function emptyToNull(value: string | undefined): string | null {
  const trimmed = value?.trim() ?? "";
  return trimmed === "" ? null : trimmed;
}
