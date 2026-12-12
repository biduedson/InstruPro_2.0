import "server-only";

import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { executionDraftSummarySchema, type ExecutionDraftSummary } from "./execution-draft";

export async function getExecutionDrafts(workspaceUnitId?: string): Promise<ExecutionDraftSummary[] | null> {
  const supabase = await createSupabaseServerClient();
  const drafts = supabase.from("calibration_execution_drafts")
    .select("id, instrument_id, version, updated_at")
    .is("calibration_id", null)
    .order("updated_at", { ascending: false });
  const { data, error } = await (workspaceUnitId
    ? drafts.eq("workspace_unit_id", workspaceUnitId)
    : drafts.is("workspace_unit_id", null));
  if (error) return null;
  const parsed = z.array(executionDraftSummarySchema).safeParse(data);
  return parsed.success ? parsed.data : null;
}
