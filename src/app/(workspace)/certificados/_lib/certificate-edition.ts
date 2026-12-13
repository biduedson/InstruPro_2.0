import { z } from "zod";
import { persistedCalibrationSchema } from "../../calibracoes/_lib/calibration-record";

export const certificateEditionSchema = z.object({
  fingerprint: z.string().regex(/^[0-9a-f]{64}$/),
  payload: z.object({
    version: z.literal(1), revision: z.number().int().positive(), previous_fingerprint: z.string().nullable(),
    calibration: persistedCalibrationSchema, decision_rule: z.literal("guarded_error_span_v1"),
    reason: z.string(), note: z.string(), signed_at: z.iso.datetime({ offset: true }), signer_id: z.uuid(),
    signer_name: z.string(), signer_role: z.enum(["admin", "user", "technician", "organization_owner", "unit_admin", "unit_approver"]),
  }),
});

export type CertificateSignature = Omit<z.infer<typeof certificateEditionSchema>["payload"], "calibration"> & { fingerprint: string };

export const certificateSignerLabels: Record<CertificateSignature["signer_role"], string> = {
  admin: "Administrador", user: "Técnico", technician: "Técnico", organization_owner: "Responsável pela organização",
  unit_admin: "Administrador da unidade", unit_approver: "Aprovador da unidade",
};
