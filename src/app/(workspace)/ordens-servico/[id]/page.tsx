import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import Link from "next/link";
import { ArrowLeft, FileCheck2 } from "lucide-react";
import { notFound } from "next/navigation";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { formatDateLabel } from "@/types/calibration";
import { getInstrumentScopes } from "../../instrumentos/_lib/instrument-scopes";
import { WorkOrderRecords } from "../_components/work-order-records";
import { WorkOrderWorkflow } from "../_components/work-order-workflow";
import { getWorkOrder, getWorkOrderRecords } from "../_lib/work-order-data";
import { priorityLabels, stateLabels } from "../_lib/work-order-schema";

type Props = { params: Promise<{ id: string }> };

export default async function WorkOrderPage({ params }: Props) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const [item, scopes] = await Promise.all([getWorkOrder(id), getInstrumentScopes("/ordens-servico")]);
  if (!item) notFound();
  const scope = scopes?.find((unit) => unit.id === item.workspace_unit_id);
  if (!scope) notFound();
  const records = await getWorkOrderRecords(id);
  const canAttach = !!scope?.canEdit && (item.state === "open" || item.state === "in_progress")
    && (scope.canManage || records.actorId === item.requester_id || records.actorId === item.executor_id);
  const certificates = "/certificados?unidade=" + item.workspace_unit_id + "&id=";

  return (
    <div className="dashboard-page">
      <div className="dashboard-page-heading">
        <div><h1>OS {item.number} · {item.title}</h1><Badge variant="outline" className="mt-2">{stateLabels[item.state]}</Badge></div>
        <Button variant="outline" render={<Link href={"/ordens-servico?unidade=" + item.workspace_unit_id} />}>
          <ArrowLeft aria-hidden="true" /> Ordens da unidade
        </Button>
      </div>
      <Card className="gap-3 px-4">
        <p className="whitespace-pre-wrap break-words">{item.description}</p>
        <dl className="grid gap-3 text-sm sm:grid-cols-3">
          <div><dt className="text-muted-foreground">Instrumento</dt><dd>
            <Link className="underline" href={"/instrumentos/" + item.instrument_id}>{item.instrument_tag}</Link>
          </dd></div>
          <div><dt className="text-muted-foreground">Solicitante</dt><dd>{item.requester_name}</dd></div>
          <div><dt className="text-muted-foreground">Executor</dt><dd>{item.executor_name ?? "A definir"}</dd></div>
          <div><dt className="text-muted-foreground">Prioridade</dt><dd>{priorityLabels[item.priority]}</dd></div>
          <div><dt className="text-muted-foreground">Prazo</dt><dd>{formatDateLabel(item.due_on)}</dd></div>
        </dl>
        {item.calibration_id && <Button variant="outline" render={<Link href={certificates + item.calibration_id} />}>
          <FileCheck2 aria-hidden="true" /> Certificado vinculado
        </Button>}
      </Card>
      <WorkOrderWorkflow key={item.version} item={item} actorId={records.actorId}
        canEdit={scope?.canEdit ?? false} canManage={scope?.canManage ?? false} />
      <WorkOrderRecords id={id} unitId={item.workspace_unit_id} records={records} canAttach={canAttach} />
    </div>
  );
}
