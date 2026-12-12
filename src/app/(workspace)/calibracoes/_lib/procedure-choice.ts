import { z } from "zod";
import type { Instrument } from "@/types/calibration";
import { procedureRevisionSchema } from "../../procedimentos/_lib/procedure-schema";
import { measurementPlanSchema } from "../../procedimentos/_lib/measurement-plan";

const executionFields = procedureRevisionSchema.pick({
  revision: true, title: true, quantity: true, unit: true, range_min: true, range_max: true,
}).extend({
  range_min: z.number(),
  range_max: z.number(),
  measurement_plan: measurementPlanSchema,
});

export const procedureChoiceSchema = executionFields.extend({
  id: z.uuid(),
  procedure: z.object({ code: z.string() }),
});

export const procedureSnapshotSchema = executionFields.extend(
  procedureRevisionSchema.pick({
    method: true, acceptance_criteria: true, responsible: true, uncertainty_budget: true,
  }).shape,
).extend({
  code: z.string(),
  published_at: z.iso.datetime({ offset: true }),
});

export type ProcedureChoice = z.infer<typeof procedureChoiceSchema>;

export function matchesProcedure(choice: ProcedureChoice, instrument: Instrument): boolean {
  return choice.quantity === instrument.variable && choice.unit.trim() === instrument.unit.trim()
    && choice.range_min <= instrument.range_min && choice.range_max >= instrument.range_max;
}
