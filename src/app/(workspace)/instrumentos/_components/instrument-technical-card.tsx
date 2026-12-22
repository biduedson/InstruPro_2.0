import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { Instrument } from "@/types/calibration";

export function InstrumentTechnicalCard({ instrument }: { instrument: Instrument }) {
  const fields = [
    ["Variável", instrument.variable],
    ["Faixa", `${instrument.range_min} – ${instrument.range_max} ${instrument.unit}`],
    ["Fabricante", instrument.manufacturer],
    ["Modelo", instrument.model],
    ["Número de série", instrument.serial_number],
    ["Área / setor", instrument.area],
    ["Localização", instrument.location],
    ["Planta", instrument.plant],
    ["KKS", instrument.kks],
    ["Resolução", instrument.resolution === null ? null : `${instrument.resolution} ${instrument.unit}`],
    ["Sinal de saída", instrument.output_signal],
    ["Criticidade", instrument.criticality],
    ["Estado operacional", instrument.operational_status],
    ["Responsável pelo instrumento", instrument.responsible],
  ];

  return (
    <Card className="min-w-0">
      <CardHeader>
        <CardTitle><h2 className="font-semibold">Identificação técnica</h2></CardTitle>
      </CardHeader>
      <CardContent>
        <dl className="grid gap-x-6 gap-y-4 sm:grid-cols-2 [&_dd]:wrap-anywhere [&_dt]:text-xs [&_dt]:font-medium [&_dt]:text-muted-foreground">
          {fields.map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd className="mt-1">{value || "—"}</dd>
            </div>
          ))}
        </dl>
      </CardContent>
    </Card>
  );
}
