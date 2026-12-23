import { Alert, AlertDescription } from "@/components/ui/alert";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { Empty, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronDown, ScrollText } from "lucide-react";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { getUnitDirectory } from "../unidades/_lib/unit-directory-data";
import {
  getWorkspaceAudit,
  type WorkspaceAuditEvent,
} from "./_lib/workspace-audit-data";

export const metadata: Metadata = { title: "Auditoria | CalibSys" };

const eventLabels: Record<WorkspaceAuditEvent["event_kind"], string> = {
  unit_review_policy_changed: "Política de revisão alterada",
  unit_access_changed: "Acesso à unidade alterado",
  instrument_critical_change: "Alteração crítica no instrumento",
  calibration_certificate_opened: "Certificado aberto",
  calibration_certificate_print_requested:
    "Impressão de certificado solicitada",
  calibration_certificate_signed: "Revisão de certificado assinada",
  calibration_certificate_verification_changed:
    "Consulta pública de certificado alterada",
  integration_credential_changed: "Credencial de integração alterada",
  reference_pdf_download_requested: "Download de PDF de referência solicitado",
  report_export_prepared: "Exportação de relatório preparada",
  report_print_requested: "Impressão de relatório solicitada",
  reference_certificate_invalidated: "Certificado de referência invalidado",
  procedure_published: "Revisão de procedimento publicada",
  unit_nonconformity_policy_changed: "Política de bloqueio alterada",
  instrument_nonconformity_opened: "Não conformidade aberta",
  nonconformity_impact_updated: "Avaliação de impacto registrada",
  nonconformity_treatment_saved: "Tratamento da não conformidade registrado",
  instrument_nonconformity_closed: "Não conformidade encerrada",
};

const dateTime = new Intl.DateTimeFormat("pt-BR", {
  dateStyle: "short",
  timeStyle: "short",
  timeZone: "America/Sao_Paulo",
});

type Props = { searchParams: Promise<{ unidade?: string; antes?: string }> };

export default async function AuditoriaPage({ searchParams }: Props) {
  const [directory, params] = await Promise.all([
    getUnitDirectory(),
    searchParams,
  ]);
  const units =
    directory?.units?.filter(
      (unit) =>
        unit.workspace_organizations.created_by === directory.accountId ||
        unit.workspace_unit_members.some(
          (member) =>
            member.account_id === directory.accountId &&
            member.accepted_at !== null &&
            (member.role === "admin" || member.role === "auditor"),
        ),
    ) ?? [];
  const unit = units.find((item) => item.id === params.unidade);
  if (params.unidade !== undefined && !unit) notFound();

  const before = z.coerce.number().int().positive().safeParse(params.antes);
  const { events, nextCursor, error } = await getWorkspaceAudit(
    unit?.id,
    before.success ? before.data : undefined,
  );
  const path = unit ? "/auditoria?unidade=" + unit.id : "/auditoria";

  return (
    <div className="dashboard-page">
      <div className="dashboard-page-heading">
        <div>
          <h1>Auditoria</h1>
          <p className="dashboard-subtitle">
            Alterações críticas, documentos e exportações.
          </p>
        </div>
      </div>
      <nav aria-label="Escopo da auditoria" className="flex flex-wrap gap-2">
        {units.map((item) => (
          <Button
            key={item.id}
            variant={item.id === unit?.id ? "secondary" : "outline"}
            render={
              <Link
                href={"/auditoria?unidade=" + item.id}
                aria-current={item.id === unit?.id ? "page" : undefined}
              />
            }
          >
            {item.workspace_organizations.name} · {item.name}
          </Button>
        ))}
      </nav>
      <Card>
        <CardHeader>
          <CardTitle>
            <h2 className="flex items-center gap-2">
              <ScrollText size={18} aria-hidden="true" />{" "}
              {unit?.name ?? "Minha atividade"}
            </h2>
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {error ? (
            <Alert variant="destructive">
              <AlertDescription>
                Não foi possível consultar a trilha de auditoria.
              </AlertDescription>
            </Alert>
          ) : events.length === 0 ? (
            <Empty>
              <EmptyHeader>
                <EmptyTitle>Ainda não há eventos neste escopo.</EmptyTitle>
              </EmptyHeader>
            </Empty>
          ) : (
            <ul className="divide-y divide-border">
              {events.map((event) => (
                <li key={event.id} className="py-3 text-sm">
                  <Collapsible>
                    <CollapsibleTrigger
                      render={
                        <Button
                          type="button"
                          variant="ghost"
                          className="group h-auto min-h-8 w-full justify-start whitespace-normal text-left"
                        />
                      }
                    >
                      <ChevronDown
                        aria-hidden="true"
                        className="shrink-0 motion-safe:transition-transform group-aria-expanded:rotate-180"
                      />
                      <span className="min-w-0 break-words">
                        <strong>{eventLabels[event.event_kind]}</strong>
                        {" · "}
                        {event.actor_name || event.actor_id}
                        {" · "}
                        <time dateTime={event.occurred_at}>
                          {dateTime.format(new Date(event.occurred_at))}
                        </time>
                      </span>
                    </CollapsibleTrigger>
                    <CollapsibleContent className="mt-2 space-y-2 px-3">
                      {event.entity_id && (
                        <p className="break-all">Registro {event.entity_id}</p>
                      )}
                      {event.before_values !== null && (
                        <p className="break-words">
                          Antes · {JSON.stringify(event.before_values)}
                        </p>
                      )}
                      {event.after_values !== null && (
                        <p className="break-words">
                          Depois · {JSON.stringify(event.after_values)}
                        </p>
                      )}
                      {JSON.stringify(event.details) !== "{}" && (
                        <p className="break-words">
                          Detalhes · {JSON.stringify(event.details)}
                        </p>
                      )}
                    </CollapsibleContent>
                  </Collapsible>
                </li>
              ))}
            </ul>
          )}
          {nextCursor !== null && (
            <Button
              variant="outline"
              render={
                <Link
                  href={path + (unit ? "&" : "?") + "antes=" + nextCursor}
                />
              }
            >
              <ChevronDown aria-hidden="true" /> Eventos anteriores
            </Button>
          )}
          {before.success && (
            <Button variant="ghost" render={<Link href={path} />}>
              Voltar aos eventos recentes
            </Button>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
