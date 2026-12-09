import { z } from "zod";

export const INSTRUMENT_VARIABLES = [
  "Pressão",
  "Temperatura",
  "Vazão",
  "Nível",
] as const;

export type InstrumentVariable = (typeof INSTRUMENT_VARIABLES)[number];

export const instrumentInputSchema = z.object({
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
