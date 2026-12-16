import { z } from "zod";

import { unitRole } from "@/lib/workspace-unit-roles";
const name = z.string().trim().min(1).max(120);

export const unitDirectoryCommand = z.discriminatedUnion("command", [
  z.object({ command: z.literal("createOrganization"), organization: name, name }),
  z.object({ command: z.literal("createUnit"), organizationId: z.uuid(), name }),
  z.object({ command: z.literal("reviewPolicy"), unitId: z.uuid(), required: z.boolean() }),
  z.object({ command: z.literal("nonconformityPolicy"), unitId: z.uuid(), required: z.boolean() }),
  z.object({ command: z.literal("accept"), unitId: z.uuid() }),
]);

export const unitDirectorySchema = z.array(z.object({
  id: z.uuid(),
  name: z.string(),
  organization_id: z.uuid(),
  calibration_review_required: z.boolean(),
  block_failed_calibration: z.boolean(),
  workspace_organizations: z.object({ name: z.string(), created_by: z.uuid() }),
  workspace_unit_members: z.array(z.object({
    account_id: z.uuid(),
    role: unitRole,
    accepted_at: z.string().nullable(),
  })),
}));

export type WorkspaceUnit = z.infer<typeof unitDirectorySchema>[number];
