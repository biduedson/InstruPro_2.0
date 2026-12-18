type SerialSettings = { baudRate: number; dataBits: 8; stopBits: 1 | 2; parity: "none" | "even" | "odd" };

export type ModbusRtuSerialPort = {
  open: (settings: SerialSettings) => Promise<void>;
  close: () => Promise<void>;
  readonly readable: ReadableStream<Uint8Array> | null;
  readonly writable: WritableStream<Uint8Array> | null;
};

type SerialAccess = { requestPort: () => Promise<ModbusRtuSerialPort> };

function isSerialAccess(value: unknown): value is SerialAccess {
  return typeof value === "object" && value !== null && "requestPort" in value && typeof value.requestPort === "function";
}

export function getModbusRtuSerialAccess(): SerialAccess | null {
  if (typeof navigator === "undefined" || !globalThis.isSecureContext || !("serial" in navigator)) return null;
  return isSerialAccess(navigator.serial) ? navigator.serial : null;
}

async function readFrame(reader: ReadableStreamDefaultReader<Uint8Array>, words: number): Promise<Uint8Array> {
  const frame = new Uint8Array(words * 2 + 5);
  let length = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) throw new Error("A porta foi interrompida antes de completar a resposta Modbus.");
    if (length + value.length > frame.length) throw new Error("A resposta Modbus excedeu o tamanho esperado.");
    frame.set(value, length);
    length += value.length;

    if (length < 2) continue;
    if (frame[1] !== 0x03 && frame[1] !== 0x83) throw new Error("A resposta veio de outra função Modbus.");
    const expectedLength = frame[1] === 0x83 ? 5 : frame.length;
    if (length > expectedLength) throw new Error("A resposta Modbus excedeu o tamanho esperado.");
    if (length === expectedLength) return frame.slice(0, length);
  }
}

export async function readModbusRtuSerialFrame(
  port: ModbusRtuSerialPort,
  settings: Omit<SerialSettings, "dataBits">,
  query: Uint8Array,
  timeoutMs = 2500,
): Promise<Uint8Array> {
  if (query.length !== 8 || query[1] !== 0x03) throw new Error("A porta aceita apenas consultas Modbus de leitura FC03.");
  const words = (query[4] << 8) | query[5];
  if (words < 1 || words > 125) throw new Error("Quantidade de registradores Modbus inválida.");
  await port.open({ ...settings, dataBits: 8 });

  let reader: ReadableStreamDefaultReader<Uint8Array> | undefined;
  let writer: WritableStreamDefaultWriter<Uint8Array> | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    if (!port.readable || !port.writable) throw new Error("A porta não disponibilizou os canais de comunicação.");
    reader = port.readable.getReader();
    writer = port.writable.getWriter();
    const deadline = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error("O equipamento não respondeu a tempo. Confira o cabo, o endereço e a configuração serial.")), timeoutMs);
    });
    return await Promise.race([Promise.all([writer.write(query), readFrame(reader, words)]).then(([, frame]) => frame), deadline]);
  } finally {
    clearTimeout(timer);
    await Promise.allSettled([reader?.cancel(), writer?.abort()]);
    reader?.releaseLock();
    writer?.releaseLock();
    await port.close();
  }
}
