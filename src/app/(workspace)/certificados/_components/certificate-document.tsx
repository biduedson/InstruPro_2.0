import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import Image from "next/image";
import type { CertificateSignature } from "../_lib/certificate-edition";
import type { CertificateVerificationLink } from "../_lib/certificate-verification-link";
import { CertificateIntegrity } from "./certificate-integrity";
import { formatDateLabel } from "@/types/calibration";
import { buildCurve, type Certificate } from "../_lib/certificate-data";
import { CertificateCurveChart } from "./certificate-curve-chart";
import { CertificateMeasurementTable } from "./certificate-measurement-table";

type Props = {
  certificate: Certificate;
  signature: CertificateSignature | null;
  verificationLink: CertificateVerificationLink | null;
  substituted: boolean;
};

const number = new Intl.NumberFormat("pt-BR", { maximumSignificantDigits: 6 });

export function CertificateDocument({ certificate, signature, verificationLink, substituted }: Props) {
  const { phase, curve } = buildCurve(certificate);
  const { snapshot } = certificate;
  const span = snapshot.range_max - snapshot.range_min;
  const uncertainty = certificate.points.reduce<number | null>((largest, point) =>
    point.phase === phase ? Math.max(largest ?? 0, point.uncertainty) : largest, null);
  const technician = certificate.technician.trim() || "Não informado";
  const client = certificate.client.trim() || "Não informado";

  return (
    <Card data-print-certificate="" className="px-4 sm:px-6 print:rounded-none print:ring-0">
      <article className="certificate-sheet">
        <header className="certificate-cover">
          <div className="certificate-masthead">
            <div className="certificate-brand">
              <Image src="/logo-calibsys.png" alt="CalibSys" width={2086} height={754} className="h-auto w-full" />
            </div>
            <div className="certificate-title">
              <p>Certificado de calibração</p>
              <h2>{certificate.certificate_number}</h2>
              <span>{signature ? "Revisão " + signature.revision : "Registro original"}</span>
              {substituted && <Badge variant="outline" className="border-warning/30 bg-warning-soft text-warning">Revisão substituída</Badge>}
            </div>
          </div>
          <dl className="certificate-fields certificate-cover-data">
            <div><dt>Cliente</dt><dd>{client}</dd></div>
            <div><dt>Identificação do instrumento</dt><dd>{snapshot.tag}</dd></div>
            <div><dt>Data da calibração</dt><dd>{formatDateLabel(certificate.execution_date)}</dd></div>
            <div><dt>Parecer final</dt><dd><Badge variant={certificate.result === "Aprovado" ? "outline" : "destructive"} className={certificate.result === "Aprovado" ? "certificate-approved" : undefined}>{certificate.result}</Badge></dd></div>
          </dl>
        </header>

        <section className="certificate-panel">
          <h3>Instrumento</h3>
          <dl className="certificate-fields certificate-four-fields">
            <div><dt>Descrição</dt><dd>{snapshot.description}</dd></div>
            <div><dt>Fabricante / modelo</dt><dd>{snapshot.manufacturer} / {snapshot.model}</dd></div>
            <div><dt>Número de série</dt><dd>{snapshot.serial_number || "—"}</dd></div>
            <div><dt>Faixa histórica</dt><dd>{snapshot.range_min} a {snapshot.range_max} {snapshot.unit}</dd></div>
          </dl>
        </section>

        <section className="certificate-panel">
          <h3>Referência e condições do ensaio</h3>
          <dl className="certificate-fields certificate-print-grid">
            <div><dt>Padrão utilizado</dt><dd>{certificate.standard || "—"}</dd></div>
            <div><dt>Rastreabilidade</dt><dd>{certificate.traceability || "—"}</dd></div>
            <div><dt>Temperatura / umidade</dt><dd>{certificate.ambient_temperature || "—"} · {certificate.humidity || "—"}</dd></div>
            {certificate.reference_snapshot && (
              <div className="certificate-full-field">
                <dt>Certificado do padrão na execução</dt>
                <dd>{formatDateLabel(certificate.reference_snapshot.issued_on)} a {formatDateLabel(certificate.reference_snapshot.valid_until)}
                  {" · "}{certificate.reference_snapshot.range_min} a {certificate.reference_snapshot.range_max} {certificate.reference_snapshot.unit}
                  {" · "}U: {certificate.reference_snapshot.uncertainty} {certificate.reference_snapshot.unit}</dd>
              </div>
            )}
            {certificate.reference_snapshot?.exception && (
              <div className="certificate-full-field"><dt>Exceção autorizada por validade</dt><dd>{certificate.reference_snapshot.exception.reason}</dd></div>
            )}
          </dl>
        </section>

        <CertificateMeasurementTable certificate={certificate} />

        <dl className="certificate-metrics certificate-fields certificate-print-grid">
          <div><dt>Maior |erro| + U</dt><dd>{number.format(certificate.max_error)}<small>% da faixa</small></dd></div>
          <div><dt>Maior incerteza U · {phase}</dt><dd>{uncertainty === null ? "—" : <>{number.format(uncertainty)}<small>{snapshot.unit}</small></>}</dd></div>
          <div><dt>Tolerância histórica</dt><dd>±{number.format(snapshot.tolerance)}<small>% da faixa</small></dd></div>
        </dl>

        <div className={curve.length > 0 ? "certificate-analysis certificate-analysis-page" : "certificate-analysis"}>
          {curve.length > 0 && (
            <section aria-label={"Gráficos da fase " + phase} className="space-y-3">
              <header className="certificate-section-heading">
                <div><p>Desempenho metrológico · {phase}</p><h3>Curvas de calibração</h3></div>
                <span>{certificate.certificate_number}</span>
              </header>
              <div className="certificate-chart-grid grid gap-3 lg:grid-cols-2">
                <CertificateCurveChart curve={curve} mode="indication" unit={snapshot.unit} span={span} tolerance={snapshot.tolerance} />
                <CertificateCurveChart curve={curve} mode="error" unit={snapshot.unit} span={span} tolerance={snapshot.tolerance} />
              </div>
            </section>
          )}

          <section className="certificate-panel">
            <h3>Procedimento e observações técnicas</h3>
            <dl className="certificate-fields">
              <div><dt>Procedimento</dt><dd>{certificate.procedure || "—"}</dd></div>
              {certificate.procedure_snapshot && <>
                <div><dt>Método da revisão</dt><dd>{certificate.procedure_snapshot.method}</dd></div>
                <div><dt>Critério registrado na revisão</dt><dd>{certificate.procedure_snapshot.acceptance_criteria}</dd></div>
              </>}
              <div><dt>Observações</dt><dd>{certificate.observations || "Sem observações adicionais."}</dd></div>
            </dl>
          </section>

          <section className="certificate-endorsements" aria-label="Responsabilidade técnica e aceite">
            <div><p>Responsável pela execução</p><span className="certificate-signature-line" aria-hidden="true" /><strong>{technician}</strong>
              <span>Técnico executante{certificate.company && " · " + certificate.company}</span></div>
            <div><p>Aceite do cliente</p><span className="certificate-signature-line" aria-hidden="true" /><strong>{client}</strong>
              <span>Assinatura e data do representante</span></div>
          </section>

          {signature && <CertificateIntegrity signature={signature} verificationLink={verificationLink} />}
          <footer className="certificate-document-footer">
            Na fase {phase}, o maior |erro| + U em % da faixa deve ficar dentro da tolerância histórica. Documento baseado no registro histórico da calibração.
          </footer>
        </div>
      </article>
    </Card>
  );
}
