const READ_HOLDING = 0x03;

function crc16(bytes: Uint8Array): number {
  let crc = 0xffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) crc = (crc & 1) ? (crc >>> 1) ^ 0xa001 : crc >>> 1;
  }
  return crc;
}

export function appendRtuCrc(bytes: Uint8Array): Uint8Array {
  const crc = crc16(bytes);
  return Uint8Array.of(...bytes, crc & 0xff, crc >>> 8);
}

export function readHoldingRequest(address: number, offset: number, words: number): Uint8Array {
  return appendRtuCrc(Uint8Array.of(address, READ_HOLDING, offset >>> 8, offset & 0xff, words >>> 8, words & 0xff));
}

export function readHoldingResponse(frame: Uint8Array, address: number, words: number): Uint8Array {
  if (frame.length < 5) throw new Error("Resposta Modbus incompleta.");
  const crc = crc16(frame.subarray(0, -2));
  if (frame.at(-2) !== (crc & 0xff) || frame.at(-1) !== (crc >>> 8)) throw new Error("CRC inválido na resposta Modbus.");
  if (frame[0] !== address) throw new Error("A resposta Modbus veio de outro endereço.");
  if (frame[1] === (READ_HOLDING | 0x80) && frame.length === 5) {
    throw new Error(`Exceção Modbus (código ${frame[2]}).`);
  }
  if (frame[1] !== READ_HOLDING || frame[2] !== words * 2 || frame.length !== words * 2 + 5) {
    throw new Error("Formato de resposta Modbus inesperado.");
  }
  return frame.slice(3, -2);
}
