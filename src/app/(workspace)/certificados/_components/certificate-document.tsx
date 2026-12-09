import Image from "next/image";
import { formatDateLabel } from "@/types/calibration";
import { buildCurve, type Certificate } from "../_lib/certificate-data";
import { CertificateErrorCurve } from "./certificate-error-curve";
import { CertificateMeasurementTable } from "./certificate-measurement-table";

type Props = {
  certificate: Certificate;
};

export function CertificateDocument({ certificate }: Props) {
  const { phase, curve } = buildCurve(certificate);

  return (
    <article className="dashboard-panel space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border pb-4">
        <div className="w-44 rounded-md bg-white px-2 py-1 print:w-36">
          <Image src="/logo-calibsys.png" alt="CalibSys" width={2086} height={754} className="h-auto w-full" />
        </div>
        <div className="min-w-0 flex-1 text-center sm:text-left">
          <h2 className="text-2xl font-semibold">{certificate.certificate_number}</h2>
          <p className="text-sm text-muted-foreground">{certificate.snapshot.tag} · {certificate.snapshot.description}</p>
        </div>
        <span className={`dashboard-status ${certificate.result === "Aprovado" ? "dashboard-status-success" : "dashboard-status-danger"}`}>{certificate.result}</span>
      </div>

      <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-3">
        <div><dt className="text-muted-foreground">Data de execução</dt><dd>{formatDateLabel(certificate.execution_date)}</dd></div>
        <div><dt className="text-muted-foreground">Executante</dt><dd>{certificate.technician}</dd></div>
        <div><dt className="text-muted-foreground">Empresa</dt><dd>{certificate.company}</dd></div>
        <div><dt className="text-muted-foreground">Cliente</dt><dd>{certificate.client}</dd></div>
        <div><dt className="text-muted-foreground">Padrão utilizado</dt><dd>{certificate.standard}</dd></div>
        <div><dt className="text-muted-foreground">Rastreabilidade</dt><dd>{certificate.traceability}</dd></div>
        <div className="sm:col-span-3"><dt className="text-muted-foreground">Procedimento</dt><dd>{certificate.procedure}</dd></div>
      </dl>

      <dl className="grid grid-cols-2 gap-3 border-y border-border py-4 text-sm sm:grid-cols-4">
        <div><dt className="text-muted-foreground">Fabricante / modelo</dt><dd>{certificate.snapshot.manufacturer} / {certificate.snapshot.model}</dd></div>
        <div><dt className="text-muted-foreground">Série</dt><dd>{certificate.snapshot.serial_number}</dd></div>
        <div><dt className="text-muted-foreground">Faixa histórica</dt><dd>{certificate.snapshot.range_min} a {certificate.snapshot.range_max} {certificate.snapshot.unit}</dd></div>
        <div><dt className="text-muted-foreground">Tolerância histórica</dt><dd>± {certificate.snapshot.tolerance}% do span</dd></div>
      </dl>

      <CertificateErrorCurve curve={curve} phase={phase} />

      <CertificateMeasurementTable certificate={certificate} />

      <div className="grid gap-2 text-sm sm:grid-cols-3">
        <div><span className="text-muted-foreground">Erro máximo:</span> {certificate.max_error.toFixed(3)}% do span</div>
        <div><span className="text-muted-foreground">Temperatura:</span> {certificate.ambient_temperature || "—"}</div>
        <div><span className="text-muted-foreground">Umidade:</span> {certificate.humidity || "—"}</div>
      </div>
      {certificate.observations && <p className="rounded-md bg-muted p-3 text-sm">Observações: {certificate.observations}</p>}
      <p className="text-xs text-muted-foreground">Documento gerado a partir do snapshot histórico da calibração. Decisão calculada pelo trigger do banco; sem declaração de acreditação automática.</p>
    </article>
  );
}
