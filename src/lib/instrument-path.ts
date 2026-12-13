import { z } from "zod";

const instrumentPrefix = "/instrumentos/";
const instrumentId = z.uuid();

export function instrumentDetailPath(id: string): string {
  return instrumentPrefix + id;
}

export function getInstrumentReturnPath(value: unknown): string | null {
  if (typeof value !== "string" || !value.startsWith(instrumentPrefix)) return null;
  const id = instrumentId.safeParse(value.slice(instrumentPrefix.length));
  return id.success ? instrumentDetailPath(id.data) : null;
}
