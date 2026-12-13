import { z } from "zod";
import { calibrationDraftPayloadSchema } from "./calibration-schema";
import { executionDraftIdentitySchema } from "./execution-draft";

export const offlineDraftSchema = z.object({
  accountId: z.uuid(),
  operationId: z.uuid(),
  identity: executionDraftIdentitySchema,
  payload: calibrationDraftPayloadSchema,
  queuedAt: z.iso.datetime(),
});

export type OfflineDraft = z.infer<typeof offlineDraftSchema>;
export type OfflineSyncResult =
  | { status: "synced"; version: number }
  | { status: "session" | "access" | "review" | "retry"; message: string };
