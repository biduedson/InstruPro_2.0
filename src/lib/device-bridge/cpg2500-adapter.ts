import type { DeviceAdapter } from "./adapter-registry";

const decoder = new TextDecoder("utf-8", { fatal: true });
const pressureUnits = new Map([
  ["PA", "Pa"], ["KPA", "kPa"], ["MPA", "MPa"], ["BAR", "bar"], ["MBAR", "mbar"], ["PSI", "psi"],
]);

// Mensor command set, output format 2: current pressure with its unit.
export const CPG2500_QUERY = "?\r";

export const cpg2500Adapter: DeviceAdapter = {
  id: "wika-cpg2500",
  version: "1.0.0",
  protocol: "mensor-ascii",
  decode(frame) {
    let text: string;
    try {
      text = decoder.decode(frame);
    } catch {
      return null;
    }

    const sample = /^[ \t]*([+-]?\d+(?:\.\d+)?[Ee][+-]?\d+)[ \t]*,[ \t]*([A-Za-z]+)[ \t]*\r\n$/.exec(text);
    if (!sample || sample[0] !== text) return null;
    const value = Number(sample[1]);
    const unit = pressureUnits.get(sample[2].toUpperCase());
    if (!Number.isFinite(value) || !unit) return null;
    return { id: crypto.randomUUID(), device_at: null, quality: "valid", original: { value, unit } };
  },
};
