const MBAP_PREFIX_BYTES = 6;
const MAX_ADU_BYTES = 260;

export function readTcpHoldingRequest(transaction: number, unit: number, address: number, words: number): Uint8Array {
  const request = new Uint8Array(12);
  const fields = new DataView(request.buffer);
  fields.setUint16(0, transaction);
  fields.setUint16(4, 6);
  request[6] = unit;
  request[7] = 3;
  fields.setUint16(8, address);
  fields.setUint16(10, words);
  return request;
}

export function collectTcpResponse(chunks: Iterable<Uint8Array>, transaction: number): Uint8Array {
  const buffer = new Uint8Array(MAX_ADU_BYTES);
  const fields = new DataView(buffer.buffer);
  let received = 0;
  let expected: number | undefined;
  for (const chunk of chunks) {
    if (received + chunk.length > buffer.length) throw new Error("Resposta Modbus TCP acima do tamanho permitido.");
    buffer.set(chunk, received);
    received += chunk.length;
    if (expected === undefined && received >= MBAP_PREFIX_BYTES) {
      const length = fields.getUint16(4);
      if (length < 3 || length > MAX_ADU_BYTES - MBAP_PREFIX_BYTES) throw new Error("Comprimento MBAP inválido.");
      if (fields.getUint16(0) !== transaction) throw new Error("Identificador de transação divergente.");
      if (fields.getUint16(2) !== 0) throw new Error("Identificador de protocolo inválido.");
      expected = length + MBAP_PREFIX_BYTES;
    }
    if (expected !== undefined && received > expected) throw new Error("Comprimento MBAP divergente da resposta.");
  }
  if (received !== expected) throw new Error("Resposta Modbus TCP incompleta.");
  return buffer.subarray(0, received);
}

export function readTcpHoldingData(frame: Uint8Array, unit: number, words: number): Uint8Array {
  if (frame[6] !== unit) throw new Error("Identificador da unidade divergente.");
  if (frame[7] === 0x83 && frame.length === 9) throw new Error("Exceção Modbus (código " + frame[8] + ").");
  if (frame[7] !== 3 || frame[8] !== words * 2 || frame.length !== 9 + words * 2) {
    throw new Error("Quantidade de dados divergente da consulta.");
  }
  return frame.subarray(9);
}
