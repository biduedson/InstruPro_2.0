import { CPG2500_QUERY } from "./cpg2500-adapter";
import { createCpg2500SerialTransport, type Cpg2500SerialPort } from "./cpg2500-serial";
import type { DeviceTransport } from "./transport";

export const CPG2500_SIMULATED_SCENARIOS = {
  normal: "Normal · resposta fragmentada",
  zero: "Pressão zero",
  negative: "Pressão negativa",
  slow: "Resposta lenta",
  invalid: "Resposta inválida",
  timeout: "Sem resposta",
  disconnected: "Perda de conexão",
} as const;

export type Cpg2500Scenario = keyof typeof CPG2500_SIMULATED_SCENARIOS;

type Options = {
  scenario?: () => Cpg2500Scenario;
  delayMs?: number;
  timeoutMs?: number;
};

const encoder = new TextEncoder();
const decoder = new TextDecoder();
const frames = {
  normal: " 1.25000E+02,KPA\r\n",
  zero: " 0.00000E+00,BAR\r\n",
  negative: " -2.50000E+01,KPA\r\n",
  invalid: "E 106\r\n",
} as const;

export function createCpg2500SimulatedTransport({
  scenario = () => "normal", delayMs = 650, timeoutMs,
}: Options = {}): DeviceTransport {
  let readable: Cpg2500SerialPort["readable"] = null;
  let writable: Cpg2500SerialPort["writable"] = null;
  let pending: ReturnType<typeof setTimeout> | undefined;

  function cancelResponse() {
    if (pending !== undefined) clearTimeout(pending);
    pending = undefined;
  }

  const port: Cpg2500SerialPort = {
    get readable() { return readable; },
    get writable() { return writable; },
    async open() {
      let input: ReadableStreamDefaultController<Uint8Array> | undefined;
      readable = new ReadableStream({
        start(controller) { input = controller; },
        cancel: cancelResponse,
      });
      writable = new WritableStream({
        write(bytes) {
          const controller = input;
          if (!controller || decoder.decode(bytes) !== CPG2500_QUERY) {
            throw new Error("O simulador aceita apenas a consulta de leitura do CPG2500.");
          }
          const sample = scenario();
          if (sample === "timeout") return;
          if (sample === "disconnected") {
            controller.error(new Error("Perda de conexão simulada."));
            return;
          }
          const frame = frames[sample === "slow" ? "normal" : sample];
          const respond = () => {
            // Split CR and LF to exercise the serial framing used with real ports.
            controller.enqueue(encoder.encode(frame.slice(0, -1)));
            controller.enqueue(encoder.encode(frame.slice(-1)));
          };
          if (sample === "slow") {
            pending = setTimeout(() => {
              pending = undefined;
              respond();
            }, delayMs);
          } else {
            respond();
          }
        },
      });
    },
    async close() {
      cancelResponse();
      readable = null;
      writable = null;
    },
  };

  return { ...createCpg2500SerialTransport(port, timeoutMs), kind: "simulated-serial" };
}
