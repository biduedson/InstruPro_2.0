import type { Metadata } from "next";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { notFound } from "next/navigation";
import { InstrumentForm } from "../../_components/instrument-form";
import { getInstrumentOperator } from "../../_lib/instrument-access";
import { getInstrumentById } from "../../_lib/instrument-data";
import type { InstrumentInput } from "../../_lib/instrument-schema";

type Props = {
  params: Promise<{ id: string }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const instrument = await getInstrumentById(id);
  return { title: instrument ? `Editar ${instrument.tag} | CalibSys` : "Editar instrumento" };
}

export default async function EditInstrumentPage({ params }: Props) {
  const { id } = await params;
  const instrument = await getInstrumentById(id);

  if (!instrument) {
    notFound();
  }

  const operator = await getInstrumentOperator({ workspaceUnitId: instrument.workspace_unit_id });
  if (operator.status !== "allowed") notFound();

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
    kks: instrument.kks,
    plant: instrument.plant,
    resolution: instrument.resolution,
    criticality: instrument.criticality,
    responsible: instrument.responsible,
    operational_status: instrument.operational_status,
    last_calibration: instrument.last_calibration ?? "",
    next_calibration: instrument.next_calibration ?? "",
  };

  return (
    <div className="dashboard-page">
      <div className="dashboard-page-heading">
        <div>
          <p className="dashboard-eyebrow">CALIBSYS</p>
          <h1>Editar instrumento</h1>
          <p className="dashboard-subtitle">Atualize os dados mestres de {instrument.tag}.</p>
        </div>
      </div>
      <Card>
        <CardHeader>
          <CardTitle><h2 className="font-semibold">Dados do instrumento</h2></CardTitle>
          <CardDescription>Campos obrigatórios marcados com *.</CardDescription>
        </CardHeader>
        <CardContent>
          <InstrumentForm mode="edit" id={instrument.id} workspaceUnitId={instrument.workspace_unit_id ?? undefined} initial={initial} />
        </CardContent>
      </Card>
    </div>
  );
}
