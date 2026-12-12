import { z } from "zod";
import { CALIBRATION_CYCLES, CALIBRATION_PHASES, CALIBRATION_VARIABLES } from "@/types/calibration";

const identifier = z.string().trim().min(1);
const timestamp = z.iso.datetime({ offset: true }).refine((value) => Number.isFinite(Date.parse(value)));
const measurement = z.strictObject({
  value: z.number().finite(),
  unit: identifier,
});

const readingQualities = ["valid", "unstable", "delayed", "duplicate", "frozen", "out_of_range"] as const;

const frameMetadata = z.strictObject({
  id: identifier, // Stable for retries within the same device session.
  device_at: timestamp.nullable(),
});

export const deviceFrameSchema = z.discriminatedUnion("quality", [
  frameMetadata.extend({ quality: z.enum(readingQualities), original: measurement }),
  frameMetadata.extend({ quality: z.literal("invalid"), original: measurement.nullable() }),
]);

export type DeviceFrame = z.infer<typeof deviceFrameSchema>;

const readingTarget = z.strictObject({
  execution_id: z.uuid(),
  phase: z.enum(CALIBRATION_PHASES),
  cycle: z.enum(CALIBRATION_CYCLES),
  reference: z.number().finite(), // Nominal setpoint in the execution unit.
  point_index: z.number().int().positive().optional(),
  repetition: z.number().int().positive(),
});

const commonReading = frameMetadata.extend({
  device: z.strictObject({
    id: identifier,
    manufacturer: identifier.optional(),
    model: identifier.optional(),
    serial_number: identifier.optional(),
  }),
  session_id: identifier,
  adapter: z.strictObject({ id: identifier, version: identifier }),
  protocol: identifier,
  transport: identifier,
  quantity: z.enum(CALIBRATION_VARIABLES),
  role: z.enum(["reference", "indication"]),
  target: readingTarget.optional(),
  received_at: timestamp,
  raw_payload: z.strictObject({
    base64: z.base64(),
    expires_at: timestamp,
  }).optional(),
});

export const deviceReadingSchema = z.discriminatedUnion("quality", [
  commonReading.extend({
    quality: z.enum(readingQualities),
    original: measurement,
    normalized: measurement,
  }),
  commonReading.extend({
    quality: z.literal("invalid"),
    original: measurement.nullable(),
    normalized: z.null(),
  }),
]).refine(
  ({ raw_payload, received_at }) => !raw_payload || Date.parse(raw_payload.expires_at) > Date.parse(received_at),
  { path: ["raw_payload", "expires_at"], message: "A retenção deve expirar após a recepção da leitura." },
);

export type DeviceReading = z.infer<typeof deviceReadingSchema>;
