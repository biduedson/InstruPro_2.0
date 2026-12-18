import "server-only";

import { z } from "zod";
import { getWorkspaceOperator } from "@/lib/workspace-access";
import { CALIBRATION_CYCLES, CALIBRATION_PHASES } from "@/types/calibration";
import { getInstrumentScopes } from "../../instrumentos/_lib/instrument-scopes";
import type { DraftChoice } from "../_components/device-calibration-review";

const draftRow = z.object({
  id: z.uuid(),
  instrument_id: z.uuid(),
  version: z.number().int().positive(),
  updated_at: z.iso.datetime({ offset: true }),
  workspace_unit_id: z.uuid().nullable(),
  payload: z.object({
    points: z.array(z.object({
      reference: z.number().finite(),
      indicated: z.number().finite().nullable(),
      phase: z.enum(CALIBRATION_PHASES),
      cycle: z.enum(CALIBRATION_CYCLES),
      repetition: z.number().int().positive().optional(),
    })),
  }),
});

const instrumentRows = z.array(z.object({ id: z.uuid(), tag: z.string(), unit: z.string(), variable: z.string() }));

export async function getSerialReviewDrafts(): Promise<DraftChoice[] | null> {
  const operator = await getWorkspaceOperator();
  if (operator.status !== "allowed") return [];
  const [{ data, error }, scopes] = await Promise.all([
    operator.supabase.from("calibration_execution_drafts")
      .select("id, instrument_id, version, updated_at, workspace_unit_id, payload")
      .is("calibration_id", null)
      .order("updated_at", { ascending: false }),
    getInstrumentScopes("/calibracoes"),
  ]);
  if (error) return null;
  const units = new Map(scopes?.filter((scope) => scope.canEdit).map((scope) => [scope.id, scope.name]));
  const drafts = (data ?? []).flatMap((row) => {
    const parsed = draftRow.safeParse(row);
    if (!parsed.success) return [];
    const draft = parsed.data;
    return !draft.workspace_unit_id || units.has(draft.workspace_unit_id) ? [draft] : [];
  });
  if (!drafts.length) return [];
  const instruments = await operator.supabase.from("instruments").select("id, tag, unit, variable")
    .in("id", [...new Set(drafts.map((draft) => draft.instrument_id))]);
  const parsed = instrumentRows.safeParse(instruments.data);
  if (instruments.error || !parsed.success) return null;
  const byId = new Map(parsed.data.map((instrument) => [instrument.id, instrument]));

  return drafts.flatMap((draft) => {
    const instrument = byId.get(draft.instrument_id);
    if (!instrument) return [];
    return [{
      id: draft.id, tag: instrument.tag, updatedAt: draft.updated_at, version: draft.version,
      unit: instrument.unit.trim(), quantity: instrument.variable, scopeId: draft.workspace_unit_id,
      scopeName: draft.workspace_unit_id ? units.get(draft.workspace_unit_id) : undefined,
      points: draft.payload.points.flatMap((point, index) => point.indicated === null
        ? [{ position: index + 1, reference: point.reference, phase: point.phase, cycle: point.cycle, repetition: point.repetition }]
        : []),
    }];
  });
}
