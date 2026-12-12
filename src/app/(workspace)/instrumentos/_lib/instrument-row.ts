import { emptyToNull, type InstrumentInput } from "./instrument-schema";

type InstrumentInsert = Omit<InstrumentInput, "last_calibration" | "next_calibration"> & {
  last_calibration: string | null;
  next_calibration: string | null;
};

export function toInstrumentRow(input: InstrumentInput): InstrumentInsert {
  return {
    tag: input.tag,
    description: input.description,
    manufacturer: input.manufacturer,
    model: input.model,
    serial_number: input.serial_number,
    location: input.location,
    area: input.area,
    variable: input.variable,
    range_min: input.range_min,
    range_max: input.range_max,
    unit: input.unit,
    output_signal: input.output_signal,
    tolerance: input.tolerance,
    frequency_months: input.frequency_months,
    technician: input.technician,
    kks: input.kks,
    plant: input.plant,
    resolution: input.resolution,
    criticality: input.criticality,
    responsible: input.responsible,
    operational_status: input.operational_status,
    last_calibration: emptyToNull(input.last_calibration),
    next_calibration: emptyToNull(input.next_calibration),
  };
}
