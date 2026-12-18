import { CALIBRATION_VARIABLES } from "@/types/calibration";
import { normalizeMeasurement } from "./normalize-measurement";
import type { DeviceReading } from "./reading";

export function createNovusCalibrationReading(
  model: "N1200" | "FieldLogger",
  channel: number,
  measurement: { unit: string; value: number },
): DeviceReading | null {
  const quantity = CALIBRATION_VARIABLES.find((item) => normalizeMeasurement(item, measurement, measurement.unit));
  if (!quantity) return null;
  const adapter = model === "N1200" ? "novus-n1200" : "novus-fieldlogger";

  return {
    id: crypto.randomUUID(),
    session_id: crypto.randomUUID(),
    device_at: null,
    received_at: new Date().toISOString(),
    device: {
      id: model === "N1200" ? adapter : adapter + "-canal-" + channel,
      manufacturer: "NOVUS",
      model,
    },
    adapter: { id: adapter, version: "1.0.0" },
    protocol: "modbus-rtu",
    transport: "web-serial",
    quantity,
    role: "indication",
    quality: "valid",
    original: measurement,
    normalized: measurement,
  };
}
