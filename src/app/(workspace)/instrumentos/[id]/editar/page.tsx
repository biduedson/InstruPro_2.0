import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { InstrumentForm } from "../../_components/instrument-form";
import { getInstrumentById } from "../../_lib/instrument-data";
import type { InstrumentInput } from "../../_lib/instrument-schema";

type Props = {
  params: Promise<{ id: string }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const instrument = await getInstrumentById(id);
  return { title: instrument ? `Editar ${instrument.tag} | InstruPro 2.0` : "Editar instrumento" };
}

export default async function EditInstrumentPage({ params }: Props) {
  const { id } = await params;
  const instrument = await getInstrumentById(id);

  if (!instrument) {
    notFound();
  }

  const initial: InstrumentInput = {
    tag: instrument.tag,
    description: instrument.description,
    manufacturer: instrument.manufacturer,
    model: instrument.model,
    serial_number: instrument.serial_number,
    location: instrument.location,
    area: instrument.area,
    variable: instrument.variable as InstrumentInput["variable"],
    range_min: instrument.range_min,
    range_max: instrument.range_max,
    unit: instrument.unit,
    output_signal: instrument.output_signal,
    tolerance: instrument.tolerance,
    frequency_months: instrument.frequency_months,
    technician: instrument.technician,
    last_calibration: instrument.last_calibration ?? "",
    next_calibration: instrument.next_calibration ?? "",
  };

  return (
    <div className="dashboard-page">
      <div className="dashboard-page-heading">
        <div>
          <p className="dashboard-eyebrow">INSTRUPRO 2.0</p>
          <h1>Editar instrumento</h1>
          <p className="dashboard-subtitle">Atualize os dados mestres de {instrument.tag}.</p>
        </div>
      </div>
      <InstrumentForm mode="edit" id={instrument.id} initial={initial} />
    </div>
  );
}
