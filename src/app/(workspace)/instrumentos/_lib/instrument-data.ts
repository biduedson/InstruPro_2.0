import "server-only";

import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { Instrument } from "@/types/calibration";

import { instrumentRegistrySchema } from "./instrument-schema";

export const instrumentRowSchema = instrumentRegistrySchema.extend({
  id: z.uuid(),
  workspace_unit_id: z.uuid().nullable(),
  tag: z.string(),
  description: z.string(),
  manufacturer: z.string(),
  model: z.string(),
  serial_number: z.string(),
  location: z.string(),
  area: z.string(),
  variable: z.string(),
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

export const instrumentSelectColumns =
  "id, workspace_unit_id, tag, description, manufacturer, model, serial_number, location, area, variable, range_min, range_max, unit, output_signal, tolerance, frequency_months, last_calibration, next_calibration, technician, last_result, resolution, criticality, responsible, operational_status, kks, plant";

export type InstrumentFilters = {
  workspaceUnitId?: string;
  all?: boolean;
  search?: string;
  variable?: string;
};

export type InstrumentsResult = {
  instruments: Instrument[];
  errorMessage: string | null;
};

export async function getInstruments(
  filters: InstrumentFilters = {},
): Promise<InstrumentsResult> {
  const supabase = await createSupabaseServerClient();

  const makeQuery = () => {
    let query = supabase.from("instruments").select(instrumentSelectColumns).order("tag");
    query = filters.workspaceUnitId
      ? query.eq("workspace_unit_id", filters.workspaceUnitId)
      : query.is("workspace_unit_id", null);

    const search = filters.search?.trim();
    if (search) {
      const pattern = `%${search}%`;
      query = query.or(
        `tag.ilike.${pattern},description.ilike.${pattern},manufacturer.ilike.${pattern},serial_number.ilike.${pattern},location.ilike.${pattern},area.ilike.${pattern}`,
      );
    }
    const variable = filters.variable?.trim();
    return variable && variable !== "Todas" ? query.eq("variable", variable) : query;
  };

  const instruments: Instrument[] = [];
  let after: string | undefined;
  do {
    const query = makeQuery();
    if (filters.all) query.limit(500);
    if (after !== undefined) query.gt("tag", after);
    const { data, error } = await query;
    if (error) {
      return { instruments: [], errorMessage: "Não foi possível carregar os instrumentos." };
    }

    const parsed = z.array(instrumentRowSchema).safeParse(data);
    if (!parsed.success) {
      return { instruments: [], errorMessage: "Os dados de instrumentos recebidos do banco estão inválidos." };
    }

    instruments.push(...parsed.data.map((row) => ({
      ...row,
      last_calibration: row.last_calibration?.slice(0, 10) ?? null,
      next_calibration: row.next_calibration?.slice(0, 10) ?? null,
    })));
    // Tags are unique within an inventory and use its existing database order.
    after = filters.all ? parsed.data.at(-1)?.tag : undefined;
  } while (after !== undefined);

  return { instruments, errorMessage: null };
}

export async function getInstrumentById(id: string): Promise<(Instrument & { workspace_unit_id: string | null }) | null> {
  if (!z.uuid().safeParse(id).success) return null;
  const supabase = await createSupabaseServerClient();

  const { data, error } = await supabase
    .from("instruments")
    .select(instrumentSelectColumns)
    .eq("id", id)
    .maybeSingle();

  if (error || !data) {
    return null;
  }

  const parsed = instrumentRowSchema.safeParse(data);
  if (!parsed.success) {
    return null;
  }

  return {
    ...parsed.data,
    last_calibration: parsed.data.last_calibration?.slice(0, 10) ?? null,
    next_calibration: parsed.data.next_calibration?.slice(0, 10) ?? null,
  };
}
