import type { DeviceAdapter } from "./adapter-registry";
import { deviceFrameSchema } from "./reading";

const decoder = new TextDecoder("utf-8", { fatal: true });

export const simulatorAdapter: DeviceAdapter = {
  id: "simulator",
  version: "1.0.0",
  protocol: "simulator-json",
  decode(frame) {
    let payload: unknown;
    try {
      payload = JSON.parse(decoder.decode(frame));
    } catch {
      return null;
    }

    const result = deviceFrameSchema.safeParse(payload);
    return result.success ? result.data : null;
  },
};
