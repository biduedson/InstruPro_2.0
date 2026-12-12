import type { CalibrationVariable } from "@/types/calibration";
import type { DeviceFrame } from "./reading";

type Measurement = NonNullable<DeviceFrame["original"]>;

const unitGroups: Record<Exclude<CalibrationVariable, "Temperatura">, readonly ReadonlyMap<string, number>[]> = {
  "Pressão": [new Map(Object.entries({ Pa: 1, kPa: 1e3, MPa: 1e6, bar: 1e5, hPa: 100, mbar: 100, psi: 6894.757 }))],
  "Vazão": [new Map(Object.entries({ "m³/h": 1, "L/min": 0.06, "L/s": 3.6 })), new Map([["kg/h", 1]])],
  "Nível": [new Map(Object.entries({ m: 1, cm: 1e-2, mm: 1e-3 })), new Map([["%", 1]])],
  "Tensão elétrica": [new Map(Object.entries({ V: 1, mV: 1e-3, "µV": 1e-6, kV: 1e3 }))],
  "Corrente elétrica": [new Map(Object.entries({ A: 1, mA: 1e-3, "µA": 1e-6 }))],
  "Resistência elétrica": [new Map(Object.entries({ "Ω": 1, "mΩ": 1e-3, "kΩ": 1e3, "MΩ": 1e6 }))],
};

type TemperatureUnit = "°C" | "°F" | "K";

function isTemperatureUnit(unit: string): unit is TemperatureUnit {
  return unit === "°C" || unit === "°F" || unit === "K";
}

function convertTemperature(value: number, unit: string, target: string): number | undefined {
  if (!isTemperatureUnit(unit) || !isTemperatureUnit(target)) return;
  if (unit === target) return value;
  const celsius = unit === "°F" ? (value - 32) / 1.8 : unit === "K" ? value - 273.15 : value;
  if (target === "°F") return celsius * 1.8 + 32;
  if (target === "K") return celsius + 273.15;
  return celsius;
}

function convertScale(value: number, unit: string, target: string, groups: readonly ReadonlyMap<string, number>[]): number | undefined {
  for (const group of groups) {
    const from = group.get(unit);
    const to = group.get(target);
    if (from !== undefined && to !== undefined) return value * (from / to);
  }
}

function unitKey(unit: string): string {
  return unit.trim().normalize("NFC").replaceAll("μ", "µ");
}

export function normalizeMeasurement(quantity: CalibrationVariable, original: Measurement, targetUnit: string): Measurement | null {
  const from = unitKey(original.unit);
  const to = unitKey(targetUnit);
  const value = quantity === "Temperatura"
    ? convertTemperature(original.value, from, to)
    : convertScale(original.value, from, to, unitGroups[quantity]);

  return value !== undefined && Number.isFinite(value) ? { value, unit: targetUnit.trim() } : null;
}
