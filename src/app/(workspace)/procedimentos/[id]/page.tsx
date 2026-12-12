import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { getUserProfile } from "@/lib/profile";
import { publishCalibrationProcedureRevision, startCalibrationProcedureRevision } from "../_actions/procedure-actions";
import { ProcedureCommand } from "../_components/procedure-command";
import { ProcedureDraftForm } from "../_components/procedure-draft-form";
import { countPlannedReadings, formatProcedurePoints } from "../_lib/measurement-plan";
import { formatUncertainty, UNCERTAINTY_BASES } from "../_lib/uncertainty-budget";
import { getCalibrationProcedure } from "../_lib/procedure-data";

export const metadata: Metadata = { title: "Revisões do procedimento | CalibSys" };

const timestamp = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: "America/Sao_Paulo" });

type Props = { params: Promise<{ id: string }> };

export default async function ProcedurePage({ params }: Props) {
  const { id } = await params;
  const [procedure, profile] = await Promise.all([getCalibrationProcedure(id), getUserProfile()]);
  if (!procedure) notFound();

  const draft = procedure.revisions.find((item) => !item.published_at);
  const published = procedure.revisions.filter((item) => item.published_at !== null);

  return (
    <div className="dashboard-page">
      <div className="dashboard-page-heading">
        <div><h1>{procedure.code}</h1><p className="dashboard-subtitle">{procedure.revisions[0]?.title}</p></div>
        <Link href="/procedimentos" className="dashboard-inline-link">Voltar aos procedimentos</Link>
      </div>
      <section className="dashboard-panel space-y-4">
        {draft ? (
          <>
            <h2 className="font-semibold">Rascunho da revisão {draft.revision}</h2>
            <ProcedureDraftForm procedureId={id} draft={draft} />
            {profile?.role === "admin" && (
              <div className="space-y-2 border-t border-border pt-4">
                <p className="text-sm text-muted-foreground">Salve as alterações antes de publicar. A publicação fixa o conteúdo da revisão salva.</p>
                <ProcedureCommand label="Publicar revisão"
                  action={publishCalibrationProcedureRevision.bind(null, id, draft.id, draft.updated_at)} />
              </div>
            )}
          </>
        ) : (
          <>
            <h2 className="font-semibold">Nova revisão</h2>
            <ProcedureCommand label="Criar rascunho da próxima revisão" action={startCalibrationProcedureRevision.bind(null, id)} />
          </>
        )}
      </section>
      <section className="dashboard-panel space-y-4">
        <h2 className="font-semibold">Revisões publicadas</h2>
        {published.length === 0 && <p>Nenhuma revisão publicada.</p>}
        {published.map((revision) => (
          <article key={revision.id} className="space-y-2 rounded-md border border-border p-3 text-sm">
            <h3 className="font-semibold">Revisão {revision.revision} · {revision.title}</h3>
            <p>{revision.quantity} · {revision.range_min} a {revision.range_max} {revision.unit}</p>
            <p>Responsável técnico: {revision.responsible}</p>
            {revision.published_at && <p className="text-muted-foreground">
              Publicada em {timestamp.format(new Date(revision.published_at))} · Conta {revision.published_by}
            </p>}
            <dl className="space-y-1">
              <dt className="font-medium">Configuração das medições</dt>
              {revision.measurement_plan ? (
                <dd>
                  <p>Pontos (% da faixa): {formatProcedurePoints(revision.measurement_plan.points)}</p>
                  <p>Sentidos: {revision.measurement_plan.cycles.join(", ")} · Fases: {revision.measurement_plan.phases.join(", ")}</p>
                  <p>{revision.measurement_plan.repetitions} repetições por combinação · {countPlannedReadings(revision.measurement_plan)} leituras</p>
                </dd>
              ) : <dd>Configuração de medições introduzida em revisões posteriores.</dd>}
              {revision.uncertainty_budget && (
                <>
                  <dt className="font-medium">Orçamento de incerteza</dt>
                  <dd>
                    <p>Combinada (u_c): {formatUncertainty(revision.uncertainty_budget.combined_uncertainty)} {revision.unit}
                      {" · "}Expandida (U): {formatUncertainty(revision.uncertainty_budget.expanded_uncertainty)} {revision.unit}
                      {" · "}k = {formatUncertainty(revision.uncertainty_budget.coverage_factor)}</p>
                    <ul className="list-disc pl-5">
                      {revision.uncertainty_budget.components.map((item, index) => (
                        <li key={index}>{item.description} · {UNCERTAINTY_BASES[item.basis]} · {formatUncertainty(item.magnitude)} {item.unit}
                          {" · "}Sensibilidade: {formatUncertainty(item.sensitivity)}
                          {item.source_coverage_factor !== null && ` · k de origem: ${formatUncertainty(item.source_coverage_factor)}`}
                        </li>
                      ))}
                    </ul>
                  </dd>
                </>
              )}
              <dt className="font-medium">Método</dt>
              <dd className="whitespace-pre-wrap break-words">{revision.method}</dd>
              <dt className="font-medium">Critério de aceitação</dt>
              <dd className="whitespace-pre-wrap break-words">{revision.acceptance_criteria}</dd>
            </dl>
          </article>
        ))}
      </section>
    </div>
  );
}
