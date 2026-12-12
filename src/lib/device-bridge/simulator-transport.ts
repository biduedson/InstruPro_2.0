import type { DeviceFrame } from "./reading";
import type { DeviceTransport } from "./transport";

export const SIMULATOR_SCENARIOS = ["normal", "unstable", "delayed", "invalid", "connection_loss"] as const;

export type SimulatorScenario = (typeof SIMULATOR_SCENARIOS)[number];

type Options = {
  original: NonNullable<DeviceFrame["original"]>;
  scenario: () => SimulatorScenario;
  clock?: () => Date;
};

const encoder = new TextEncoder();

export function createSimulatorTransport({ original, scenario, clock = () => new Date() }: Options): DeviceTransport {
  return {
    kind: "internal",
    async open() {
      let closed = false;
      return {
        async read(signal) {
          signal?.throwIfAborted();
          if (closed) throw new Error("A sessão do simulador está fechada.");
          const sample = scenario();
          if (sample === "connection_loss") throw new Error("Perda de conexão simulada.");
          if (sample === "invalid") return encoder.encode("{");

          const timestamp = clock().getTime() - (sample === "delayed" ? 30_000 : 0);
          const frame: DeviceFrame = {
            id: crypto.randomUUID(),
            device_at: new Date(timestamp).toISOString(),
            original,
            quality: sample === "normal" ? "valid" : sample,
          };
          return encoder.encode(JSON.stringify(frame));
        },
        async close() {
          closed = true;
        },
      };
    },
  };
}
