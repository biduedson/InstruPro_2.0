export type DeviceTransportConnection = {
  // Null means there is no frame to interpret. A lost connection rejects the read.
  read: (signal?: AbortSignal) => Promise<Uint8Array | null>;
  // A failed close can be retried before the session opens another connection.
  close: () => Promise<void>;
};

export type DeviceTransport = {
  kind: string;
  open: () => Promise<DeviceTransportConnection>;
};
