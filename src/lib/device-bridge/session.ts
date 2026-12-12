import type { DeviceAdapter } from "./adapter-registry";
import { normalizeMeasurement } from "./normalize-measurement";
import { deviceReadingSchema, type DeviceReading } from "./reading";
import type { DeviceTransport, DeviceTransportConnection } from "./transport";

type Options = {
  adapter: DeviceAdapter;
  transport: DeviceTransport;
  device: DeviceReading["device"];
  quantity: DeviceReading["quantity"];
  role: DeviceReading["role"];
  unit: string;
  clock?: () => Date;
  retentionExpiresAt?: (receivedAt: string) => Date | null;
};

type ReadOptions = {
  target?: DeviceReading["target"];
  signal?: AbortSignal;
};

function retainBytes(frame: Uint8Array, expiresAt: Date): NonNullable<DeviceReading["raw_payload"]> {
  let bytes = "";
  for (const byte of frame) bytes += String.fromCharCode(byte);
  return { base64: btoa(bytes), expires_at: expiresAt.toISOString() };
}

export class DeviceSession {
  private readonly options: Options;
  private active: { id: string; connection: DeviceTransportConnection } | null = null;
  private pendingClose: DeviceTransportConnection | null = null;
  private busy = false;

  constructor(options: Options) {
    this.options = { ...options, device: { ...options.device } };
  }

  get sessionId(): string | null {
    return this.active?.id ?? null;
  }

  connect(): Promise<string> {
    return this.exclusive(() => this.open());
  }

  reconnect(): Promise<string> {
    return this.exclusive(async () => {
      await this.close();
      return this.open();
    });
  }

  disconnect(): Promise<void> {
    return this.exclusive(() => this.close());
  }

  read({ target, signal }: ReadOptions = {}): Promise<DeviceReading | null> {
    return this.exclusive(async () => {
      const active = this.active;
      if (!active) throw new Error("Conecte o dispositivo antes de ler.");
      signal?.throwIfAborted();
      let frame: Uint8Array | null;
      try {
        frame = await active.connection.read(signal);
      } catch (error) {
        try {
          await this.close();
        } catch (closeError) {
          throw new AggregateError([error, closeError], "Falha na leitura e ao fechar o transporte.");
        }
        throw error;
      }
      return frame === null ? null : this.interpret(frame, active.id, target);
    });
  }

  private async open(): Promise<string> {
    if (this.active) return this.active.id;
    if (this.pendingClose) await this.close();
    const id = crypto.randomUUID();
    const connection = await this.options.transport.open();
    this.active = { id, connection };
    return id;
  }

  private async close(): Promise<void> {
    this.pendingClose = this.active?.connection ?? this.pendingClose;
    this.active = null;
    await this.pendingClose?.close();
    this.pendingClose = null;
  }

  private async exclusive<T>(operation: () => Promise<T>): Promise<T> {
    if (this.busy) throw new Error("Já existe uma operação em andamento nesta conexão.");
    this.busy = true;
    try {
      return await operation();
    } finally {
      this.busy = false;
    }
  }

  private interpret(frame: Uint8Array, sessionId: string, target: DeviceReading["target"]): DeviceReading {
    const { adapter, device, transport, quantity, role, unit, clock, retentionExpiresAt } = this.options;
    const received_at = (clock?.() ?? new Date()).toISOString();
    const expiresAt = retentionExpiresAt?.(received_at);
    const raw_payload = expiresAt ? retainBytes(frame, expiresAt) : undefined;
    const decoded = adapter.decode(frame);
    const original = decoded?.original ?? null;
    const normalized = decoded && decoded.quality !== "invalid"
      ? normalizeMeasurement(quantity, decoded.original, unit)
      : null;

    return deviceReadingSchema.parse({
      id: decoded?.id ?? crypto.randomUUID(),
      device,
      session_id: sessionId,
      adapter: { id: adapter.id, version: adapter.version },
      protocol: adapter.protocol,
      transport: transport.kind,
      quantity,
      role,
      target,
      received_at,
      device_at: decoded?.device_at ?? null,
      raw_payload,
      quality: normalized && decoded ? decoded.quality : "invalid",
      original,
      normalized,
    });
  }
}
