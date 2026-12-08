import Link from "next/link";
import {
  ArrowRight,
  ArrowUpRight,
  CalendarDays,
  CheckCheck,
  Clock3,
  Gauge,
  Layers,
  Thermometer,
  TriangleAlert,
  Waves,
  type LucideIcon,
} from "lucide-react";
import {
  formatDateLabel,
  getCalibrationStatus,
  type Instrument,
} from "@/types/calibration";

const variableIcons: Record<string, LucideIcon> = {
  Pressão: Gauge,
  Temperatura: Thermometer,
  Vazão: Waves,
  Nível: Layers,
};

const statusClasses = {
  "Em dia": "dashboard-status-success",
  "Próximo do vencimento": "dashboard-status-warning",
  Vencido: "dashboard-status-danger",
  "Sem calibração": "dashboard-status-neutral",
  Reprovado: "dashboard-status-danger",
} as const;

function VariableLabel({ variable }: { variable: string }) {
  const Icon = variableIcons[variable as keyof typeof variableIcons] ?? Gauge;

  return (
    <span className="dashboard-variable">
      <Icon size={12} aria-hidden="true" />
      {variable}
    </span>
  );
}

function StatusBadge({ instrument, today }: { instrument: Instrument; today: string }) {
  const status = getCalibrationStatus(instrument, today);

  return (
    <span className={`dashboard-status ${statusClasses[status]}`}>
      {status === "Próximo do vencimento" ? "A vencer" : status}
    </span>
  );
}

export function UpcomingCalibrations({
  instruments,
  today,
}: {
  instruments: Instrument[];
  today: string;
}) {
  return (
    <section className="dashboard-table-section">
      <div className="dashboard-panel-head">
        <h2>
          Próximas calibrações{" "}
          <span className="dashboard-count">{instruments.length} instrumentos</span>
        </h2>
        <Link href="/planejamento" className="dashboard-inline-link">
          Ver todos <ArrowRight size={12} aria-hidden="true" />
        </Link>
      </div>
      <div className="dashboard-table-frame">
        <div className="dashboard-table-scroll">
          <table className="dashboard-table">
            <thead>
              <tr>
                <th>Instrumento</th>
                <th>Variável</th>
                <th>Vencimento</th>
                <th>Situação</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {instruments.map((instrument) => (
                <tr key={instrument.id}>
                  <td>
                    <Link
                      href={`/instrumentos?q=${encodeURIComponent(instrument.tag)}`}
                      className="dashboard-tag"
                    >
                      {instrument.tag}
                    </Link>
                    <div className="dashboard-instrument-desc">{instrument.description}</div>
                  </td>
                  <td>
                    <VariableLabel variable={instrument.variable} />
                  </td>
                  <td>{formatDateLabel(instrument.next_calibration)}</td>
                  <td>
                    <StatusBadge instrument={instrument} today={today} />
                  </td>
                  <td>
                    <Link
                      href={`/calibracoes?tag=${encodeURIComponent(instrument.tag)}`}
                      aria-label={`Calibrar ${instrument.tag}`}
                      title={`Calibrar ${instrument.tag}`}
                      className="dashboard-icon-link"
                    >
                      <ArrowUpRight size={14} aria-hidden="true" />
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!instruments.length && (
            <div className="dashboard-empty">Nenhuma calibração programada.</div>
          )}
        </div>
        <div className="dashboard-table-foot">
          <span>Ordenado por data de vencimento</span>
          <span>Atualizado hoje</span>
        </div>
      </div>
    </section>
  );
}

export function AttentionAlerts({
  instruments,
  today,
  alertCount,
}: {
  instruments: Instrument[];
  today: string;
  alertCount: number;
}) {
  return (
    <section className="dashboard-alert-section">
      <div className="dashboard-panel-head">
        <h2>Central de atenção</h2>
        <span className="dashboard-status dashboard-status-danger">{alertCount} alertas</span>
      </div>
      {instruments.map((instrument) => {
        const overdue = ["Vencido", "Reprovado"].includes(
          getCalibrationStatus(instrument, today),
        );

        return (
          <Link
            href={`/instrumentos?q=${encodeURIComponent(instrument.tag)}`}
            key={instrument.id}
            className="dashboard-alert-row"
          >
            <span className={`dashboard-alert-icon ${overdue ? "" : "warning"}`}>
              {overdue ? (
                <TriangleAlert size={17} aria-hidden="true" />
              ) : (
                <Clock3 size={17} aria-hidden="true" />
              )}
            </span>
            <div>
              <h3>
                {overdue ? "Calibração vencida" : "Vencimento próximo"} · {instrument.tag}
              </h3>
              <p>
                {instrument.description}
                <br />
                {instrument.area}
              </p>
              <div className="dashboard-alert-date">
                <CalendarDays size={10} aria-hidden="true" />
                {formatDateLabel(instrument.next_calibration)}
              </div>
            </div>
            <ArrowUpRight size={13} className="dashboard-alert-arrow" aria-hidden="true" />
          </Link>
        );
      })}
      {!instruments.length && (
        <div className="dashboard-empty">
          <CheckCheck size={25} aria-hidden="true" />
          Nenhuma pendência no momento.
        </div>
      )}
      <Link href="/planejamento" className="dashboard-alert-link">
        Acompanhar planejamento <ArrowRight size={12} aria-hidden="true" />
      </Link>
    </section>
  );
}
