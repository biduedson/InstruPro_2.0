import { CPG2500_QUERY } from "./cpg2500-adapter";
import type { DeviceTransport } from "./transport";

const serialOptions = {
  baudRate: 57600,
  dataBits: 8,
  stopBits: 1,
  parity: "none",
} as const;
const query = new TextEncoder().encode(CPG2500_QUERY);
const maxResponseBytes = 256;

export type Cpg2500SerialPort = {
  open: (options: typeof serialOptions) => Promise<void>;
  close: () => Promise<void>;
  readonly readable: ReadableStream<Uint8Array> | null;
  readonly writable: WritableStream<Uint8Array> | null;
};

type SerialAccess = { requestPort: () => Promise<Cpg2500SerialPort> };

function isSerialAccess(value: unknown): value is SerialAccess {
  return typeof value === "object" && value !== null && "requestPort" in value && typeof value.requestPort === "function";
}

export function getCpg2500SerialAccess(): SerialAccess | null {
  if (typeof navigator === "undefined" || !globalThis.isSecureContext || !("serial" in navigator)) return null;
  return isSerialAccess(navigator.serial) ? navigator.serial : null;
}

async function readResponse(reader: ReadableStreamDefaultReader<Uint8Array>): Promise<Uint8Array> {
  const frame = new Uint8Array(maxResponseBytes);
  let size = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) throw new Error("A porta serial foi interrompida.");
    for (const [index, byte] of value.entries()) {
      if (size === frame.length) throw new Error("A resposta serial excedeu o limite da leitura.");
      frame[size++] = byte;
      if (byte !== 10) continue;
      if (size < 2 || frame[size - 2] !== 13 || index !== value.length - 1) {
        throw new Error("A porta retornou uma resposta serial inesperada.");
      }
      return frame.slice(0, size);
    }
  }
}

export function createCpg2500SerialTransport(port: Cpg2500SerialPort, timeoutMs = 2500): DeviceTransport {
  return {
    kind: "web-serial",
    async open() {
      await port.open(serialOptions);
      if (!port.readable || !port.writable) {
        await port.close();
        throw new Error("A porta não disponibilizou os canais de comunicação.");
      }

      const reader = port.readable.getReader();
      const writer = port.writable.getWriter();
      let released = false;
      let closed = false;
      return {
        async read(signal) {
          const timeout = AbortSignal.timeout(timeoutMs);
          const stop = signal ? AbortSignal.any([timeout, signal]) : timeout;
          stop.throwIfAborted();
          let onAbort: () => void = () => {};
          const deadline = new Promise<never>((_, reject) => {
            onAbort = () => reject(timeout.aborted ? new Error("O CPG2500 não respondeu a tempo.") : stop.reason);
            stop.addEventListener("abort", onAbort, { once: true });
          });

          try {
            return await Promise.race([
              writer.write(query).then(() => readResponse(reader)),
              deadline,
            ]);
          } finally {
            stop.removeEventListener("abort", onAbort);
          }
        },
        async close() {
          if (!released) {
            await Promise.allSettled([reader.cancel(), writer.abort()]);
            reader.releaseLock();
            writer.releaseLock();
            released = true;
          }
          if (!closed) {
            await port.close();
            closed = true;
          }
        },
      };
    },
  };
}
