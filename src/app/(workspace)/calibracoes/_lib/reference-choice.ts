import { z } from "zod";
import type { Instrument } from "@/types/calibration";

const coverage = z.object({
  quantity: z.string(),
  unit: z.string(),
  range_min: z.number(),
  range_max: z.number(),
});

export const referenceChoiceSchema = coverage.extend({
  id: z.uuid(),
  issuer: z.string(),
  certificate_number: z.string(),
  revision: z.number().int(),
  issued_on: z.iso.date(),
  valid_until: z.iso.date(),
  standard: coverage.extend({ code: z.string(), status: z.string() }),
});

export type ReferenceChoice = z.infer<typeof referenceChoiceSchema>;

export function matchesCalibration(
  choice: ReferenceChoice,
  instrument: Pick<Instrument, "variable" | "unit" | "range_min" | "range_max">,
  date: string,
  allowExpired = false,
): boolean {
  const { standard } = choice;
  return standard.status === "Ativo"
    && date >= choice.issued_on && (date <= choice.valid_until || allowExpired)
    && [choice, standard].every((coverage) =>
      coverage.quantity === instrument.variable && coverage.unit.trim() === instrument.unit.trim()
      && coverage.range_min <= instrument.range_min && coverage.range_max >= instrument.range_max);
}
