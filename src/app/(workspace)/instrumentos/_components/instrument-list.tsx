import Link from "next/link";
import { ArrowUpRight, Gauge, Inbox, Pencil, SlidersHorizontal } from "lucide-react";
import { formatDateLabel, getCalibrationStatus, type Instrument } from "@/types/calibration";
import { Button } from "@/components/ui/button";
import { InstrumentFormDialog } from "./instrument-form-dialog";
import { DeleteInstrumentButton } from "./delete-instrument-button";

const statusClasses = {
  "Em dia": "dashboard-status-success",
  "Próximo do vencimento": "dashboard-status-warning",
  Vencido: "dashboard-status-danger",
  "Sem calibração": "dashboard-status-neutral",
  Reprovado: "dashboard-status-danger",
} as const;

export function InstrumentList({
  instruments,
  today,
  planning = false,
  totalCount,
  canEdit = true,
  workspaceUnitId,
}: {
  instruments: Instrument[];
  today: string;
  planning?: boolean;
  totalCount?: number;
  canEdit?: boolean;
  workspaceUnitId?: string;
}) {
  return (
    <section className="dashboard-table-section">
      <div className="dashboard-panel-head">
        <h2>
          {planning ? "Cronograma de instrumentos" : "Inventário de instrumentos"}{" "}
          <span className="dashboard-count">{instruments.length} registros</span>
        </h2>
        <SlidersHorizontal size={15} className="text-muted-foreground" aria-hidden="true" />
      </div>
      <div className="dashboard-table-frame">
        <div className="dashboard-table-scroll">
          <table className="dashboard-table">
            <thead>
              <tr>
                <th>Instrumento</th>
                <th>Variável / faixa</th>
                <th>Localização</th>
                <th>Estado operacional</th>
                <th>Calibração</th>
                <th>Próximo vencimento</th>
                <th><span className="sr-only">Ações</span></th>
              </tr>
            </thead>
            <tbody>
              {instruments.map((instrument) => {
                const status = getCalibrationStatus(instrument, today);
                return (
                  <tr key={instrument.id}>
                    <td>
                      <Link href={`/instrumentos/${instrument.id}`} className="dashboard-tag">
                        {instrument.tag}
                      </Link>
                      <div className="dashboard-instrument-desc">{instrument.description}</div>
                    </td>
                    <td>
                      <span className="dashboard-variable"><Gauge size={12} aria-hidden="true" />{instrument.variable}</span>
                      <div className="dashboard-instrument-desc">{instrument.range_min} – {instrument.range_max} {instrument.unit}</div>
                    </td>
                    <td>
                      {instrument.location || "—"}
                      <div className="dashboard-instrument-desc">{instrument.area}</div>
                    </td>
                    <td>{instrument.operational_status === "Bloqueado"
                      ? <span className="dashboard-status dashboard-status-danger">Bloqueado</span>
                      : instrument.operational_status ?? "Não informado"}</td>
                    <td>
                      <span className={`dashboard-status ${statusClasses[status]}`}>{status}</span>
                      {instrument.last_result && <div className="dashboard-instrument-desc">{instrument.last_result}</div>}
                    </td>
                    <td>{formatDateLabel(instrument.next_calibration)}</td>
                    <td>
                      <div className="flex items-center gap-2">
                        <Button
                          render={<Link href={`/instrumentos/${instrument.id}`} />}
                          variant="ghost"
                          size="icon-sm"
                          aria-label={`Ver instrumento ${instrument.tag}`}
                        ><ArrowUpRight size={14} aria-hidden="true" /></Button>
                        {canEdit && (
                          <>
                            <Button
                              render={<Link href={`/instrumentos/${instrument.id}/editar`} />}
                              variant="ghost"
                              size="icon-sm"
                              aria-label={`Editar instrumento ${instrument.tag}`}
                            ><Pencil size={14} aria-hidden="true" /></Button>
                            <DeleteInstrumentButton id={instrument.id} tag={instrument.tag} />
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {!instruments.length && (
            <div className="instrument-empty-state">
              <Inbox className="instrument-empty-icon" size={35} strokeWidth={1.8} aria-hidden="true" />
              <h3>{(totalCount ?? instruments.length) ? "Nenhum instrumento encontrado" : "Inventário vazio"}</h3>
              <p>{(totalCount ?? instruments.length) ? "Ajuste a busca ou os filtros para ver resultados." : canEdit ? "Cadastre o primeiro instrumento deste inventário." : "Nenhum instrumento cadastrado neste inventário."}</p>
              {canEdit && !(totalCount ?? instruments.length) && <InstrumentFormDialog mode="create" label="Cadastrar instrumento" workspaceUnitId={workspaceUnitId} />}
            </div>
          )}
        </div>
        <div className="dashboard-table-foot">
          <span>{planning ? "Instrumentos ordenados por vencimento" : "Instrumentos ordenados por tag"}</span>
          <span>{instruments.length} resultados</span>
        </div>
      </div>
    </section>
  );
}
