import { z } from "zod";
import { PAPEIS_DA_UNIDADE, unitRole } from "@/lib/workspace-unit-roles";

export const DEFAULT_UNIT_INVITE_ROLE = PAPEIS_DA_UNIDADE.leitura;

export const unitAccessCommand = z.discriminatedUnion("command", [
  z.object({
    command: z.literal("invite"),
    unitId: z.uuid(),
    email: z.string().trim().toLowerCase().max(254).pipe(z.email()),
    jobTitle: z.string().trim().min(1, "Informe o cargo da pessoa convidada.").max(100),
    role: unitRole,
  }),
  z.object({ command: z.literal("changeRole"), unitId: z.uuid(), accountId: z.uuid(), role: unitRole }),
  z.object({ command: z.literal("revoke"), unitId: z.uuid(), accountId: z.uuid() }),
  z.object({ command: z.literal("cancelEmailInvite"), unitId: z.uuid(), invitationId: z.uuid() }),
  z.object({ command: z.literal("resendEmailInvite"), unitId: z.uuid(), invitationId: z.uuid() }),
]);
