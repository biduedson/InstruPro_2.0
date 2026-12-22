import { Card, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import Link from "next/link";
import { AlertTriangle, FileCheck2, Gauge } from "lucide-react";
import { Button } from "@/components/ui/button";
import { RecordForm } from "@/components/shared/record-form";
import { formatDateLabel } from "@/types/calibration";
import { assessNonconformityImpact } from "../_actions/nonconformity-actions";
import { NonconformityTreatmentPanel } from "./nonconformity-treatment-panel";
import type { InstrumentNonconformity } from "../_lib/nonconformity-data";

type Props = {
  item: InstrumentNonconformity;
  unitId: string;
  canEdit: boolean;
  canClose: boolean;
};

export function NonconformityCard({ item, unitId, canEdit, canClose }: Props) {
  const fields = [
    {
      name: "products",
      label: "Produtos afetados",
      value: item.affected_products,
      type: "textarea",
      maxLength: 1000,
    },
    {
      name: "processes",
      label: "Processos afetados",
      value: item.affected_processes,
      type: "textarea",
      maxLength: 1000,
    },
    {
      name: "area",
      label: "Áreas afetadas",
      value: item.affected_area,
      type: "textarea",
      maxLength: 1000,
    },
    {
      name: "responsible",
      label: "Responsáveis afetados",
      value: item.affected_responsible,
      type: "textarea",
      maxLength: 1000,
    },
  ] as const;
  return (
    <Card role="article" className="px-4">
      <CardHeader className="flex flex-wrap items-center justify-between gap-3 px-0">
        <CardTitle>
          <h2 className="flex items-center gap-2">
            <AlertTriangle size={18} aria-hidden="true" /> {item.instrument_tag}
          </h2>
        </CardTitle>
        <Badge variant={item.state === "open" ? "destructive" : "secondary"}>
          {item.state === "open"
            ? "Instrumento bloqueado"
            : "Ocorrência encerrada"}
        </Badge>
      </CardHeader>
      <dl className="grid gap-3 text-sm sm:grid-cols-2">
        <div>
          <dt className="text-muted-foreground">
            Última calibração válida anterior
          </dt>
          <dd>
            {item.impact_from
              ? formatDateLabel(item.impact_from)
              : "Nenhuma encontrada no histórico"}
          </dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Data da reprovação</dt>
          <dd>{formatDateLabel(item.impact_until)}</dd>
        </div>
      </dl>
      <div className="flex flex-wrap gap-2">
        <Button
          variant="outline"
          render={<Link href={"/instrumentos/" + item.instrument_id} />}
        >
          <Gauge aria-hidden="true" /> Abrir instrumento
        </Button>
        <Button
          variant="outline"
          render={
            <Link
              href={
                "/certificados?unidade=" + unitId + "&id=" + item.calibration_id
              }
            />
          }
        >
          <FileCheck2 aria-hidden="true" /> Certificado da reprovação
        </Button>
      </div>
      <h3 className="font-semibold">
        {item.assessed_at
          ? "Impacto registrado"
          : "Avaliação de impacto pendente"}
      </h3>
      {canEdit && item.state === "open" ? (
        <RecordForm
          key={item.version}
          idPrefix={"impact-" + item.id}
          fields={fields}
          action={assessNonconformityImpact.bind(null, {
            id: item.id,
            version: item.version,
          })}
          submitLabel="Salvar avaliação"
        />
      ) : (
        <dl className="grid gap-3 text-sm sm:grid-cols-2">
          {fields.map((field) => (
            <div key={field.name}>
              <dt className="text-muted-foreground">{field.label}</dt>
              <dd className="whitespace-pre-wrap break-words">
                {field.value || "A avaliar"}
              </dd>
            </div>
          ))}
        </dl>
      )}
      <NonconformityTreatmentPanel
        item={item}
        unitId={unitId}
        canEdit={canEdit}
        canClose={canClose}
      />
    </Card>
  );
}
