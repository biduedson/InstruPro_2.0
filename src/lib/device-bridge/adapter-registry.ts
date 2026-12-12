import type { DeviceFrame } from "./reading";

export type DeviceAdapter = Readonly<{
  id: string;
  version: string;
  protocol: string;
  decode: (frame: Uint8Array) => DeviceFrame | null;
}>;

function adapterKey(id: string, version: string): string {
  return JSON.stringify([id, version]);
}

export class DeviceAdapterRegistry {
  private readonly adapters = new Map<string, DeviceAdapter>();

  register(adapter: DeviceAdapter): void {
    const key = adapterKey(adapter.id, adapter.version);
    if (this.adapters.has(key)) throw new Error("Essa versão do adaptador já está registrada.");
    this.adapters.set(key, Object.freeze({
      id: adapter.id,
      version: adapter.version,
      protocol: adapter.protocol,
      decode: adapter.decode.bind(adapter),
    }));
  }

  resolve(id: string, version: string): DeviceAdapter {
    const adapter = this.adapters.get(adapterKey(id, version));
    if (!adapter) throw new Error("Adaptador ou versão indisponível.");
    return adapter;
  }
}
