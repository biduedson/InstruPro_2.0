import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getInstrumentById } from "../_lib/instrument-data";
import { formatDateLabel, getCalibrationStatus } from "@/types/calibration";

type Props = {
  params: Promise<{ id: string }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  await params;
  return { title: "Instrumento | InstruPro 2.0" };
}

export default async function InstrumentoDetailPage({ params }: Props) {
  const { id } = await params;
  const instrument = await getInstrumentById(id);

  if (!instrument) {
    notFound();
  }

  const status = getCalibrationStatus(
    instrument,
    new Date().toISOString().slice(0, 10),
  );

  return (
    <div className="dashboard-page">
      <div className="dashboard-page-heading">
        <div>
          <p className="dashboard-eyebrow">INSTRUPRO 2.0</p>
          <h1>{instrument.tag}</h1>
          <p className="dashboard-subtitle">{instrument.description}</p>
        </div>
      </div>

      <section className="dashboard-panel" aria-label="Dados do instrumento">
        <div className="dashboard-panel-head">
          <div>
            <h2>Dados do instrumento</h2>
            <p>Visão dos campos cadastrados para este instrumento.</p>
          </div>
          <span className={`dashboard-status ${status === "Em dia" ? "dashboard-status-success" : status === "Próximo do vencimento" ? "dashboard-status-warning" : status === "Sem calibração" ? "dashboard-status-neutral" : "dashboard-status-danger"}`}>
            {status}
          </span>
        </div>
        <dl className="grid grid-cols-1 gap-3 pt-4 sm:grid-cols-2">
          <div><dt>Tag</dt><dd>{instrument.tag}</dd></div>
          <div><dt>Variável</dt><dd>{instrument.variable}</dd></div>
          <div><dt>Fabricante</dt><dd>{instrument.manufacturer || "—"}</dd></div>
          <div><dt>Modelo</dt><dd>{instrument.model || "—"}</dd></div>
          <div><dt>Número de série</dt><dd>{instrument.serial_number || "—"}</dd></div>
          <div><dt>Localização</dt><dd>{instrument.location || "—"}</dd></div>
          <div><dt>Área</dt><dd>{instrument.area}</dd></div>
          <div><dt>Unidade</dt><dd>{instrument.unit}</dd></div>
          <div><dt>Faixa mínima</dt><dd>{instrument.range_min}</dd></div>
          <div><dt>Faixa máxima</dt><dd>{instrument.range_max}</dd></div>
          <div><dt>Tolerância</dt><dd>{instrument.tolerance} %</dd></div>
          <div><dt>Frequência</dt><dd>{instrument.frequency_months} meses</dd></div>
          <div><dt>Última calibração</dt><dd>{formatDateLabel(instrument.last_calibration)}</dd></div>
          <div><dt>Próxima calibração</dt><dd>{formatDateLabel(instrument.next_calibration)}</dd></div>
          <div><dt>Técnico</dt><dd>{instrument.technician || "—"}</dd></div>
          <div><dt>Sinal de saída</dt><dd>{instrument.output_signal || "—"}</dd></div>
          <div><dt>Último resultado</dt><dd>{instrument.last_result || "—"}</dd></div>
        </dl>
      </section>
    </div>
  );
}
