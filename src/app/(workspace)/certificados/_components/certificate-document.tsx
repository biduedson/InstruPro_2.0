import Image from "next/image";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { formatDateLabel } from "@/types/calibration";
import type { Certificate } from "../_lib/certificate-data";
import {
  type CertificateSignature,
  certificateSignerLabels,
} from "../_lib/certificate-edition";
import { getMeasurementRows } from "../_lib/certificate-measurements";
import { certificateNumber as number } from "../_lib/certificate-metrics";
import type { CertificateVerificationLink } from "../_lib/certificate-verification-link";
import { CertificateDecision } from "./certificate-decision";
import { CertificateIntegrity } from "./certificate-integrity";
import { CertificateCycleTable } from "./certificate-cycle-table";
import { CertificatePrintPlot } from "./certificate-print-plot";
import { CertificateSummaryPlot } from "./certificate-summary-plot";

type Props = {
  certificate: Certificate;
  signature: CertificateSignature | null;
  verificationLink: CertificateVerificationLink | null;
  substituted: boolean;
};

const signedDate = new Intl.DateTimeFormat("pt-BR", {
  dateStyle: "short",
  timeZone: "America/Sao_Paulo",
});

export function CertificateDocument({
  certificate,
  signature,
  verificationLink,
  substituted,
}: Props) {
  const {
    snapshot,
    reference_snapshot: reference,
    procedure_snapshot: procedure,
  } = certificate;
  const phase = certificate.points.some((point) => point.phase === "As Left")
    ? "As Left"
    : "As Found";
  const rows = getMeasurementRows(certificate, phase);
  const initialRows =
    phase === "As Left" ? getMeasurementRows(certificate, "As Found") : [];
  const uncertainties = certificate.points
    .filter((point) => point.phase === phase)
    .map((point) => point.uncertainty);
  const uncertainty = uncertainties.length ? Math.max(...uncertainties) : null;
  const issued = signature
    ? signedDate.format(new Date(signature.signed_at))
    : null;
  const coverageFactor = procedure?.uncertainty_budget?.coverage_factor;

  return (
    <Card
      data-print-certificate=""
      className="px-4 sm:px-6 print:rounded-none print:ring-0"
    >
      <article className="certificate-sheet">
        <section className="certificate-cover">
          <header className="certificate-masthead">
            <div className="certificate-brand">
              <Image
                src="/logo-calibsys.png"
                alt="CalibSys"
                width={2086}
                height={754}
                className="h-auto w-full"
              />
            </div>
            <div className="certificate-title">
              <p>Certificado de calibração</p>
              <h2>{certificate.certificate_number}</h2>
              <span>
                {signature
                  ? "Revisão " + signature.revision
                  : "Registro original"}{" "}
                · Fase {phase}
              </span>
              {issued && <span>Emitido em {issued}</span>}
              {substituted && (
                <Badge
                  variant="outline"
                  className="border-warning/30 bg-warning-soft text-warning"
                >
                  Revisão substituída
                </Badge>
              )}
            </div>
          </header>

          <CertificateDecision certificate={certificate} />
          <p className="certificate-note">
            A decisão compara o maior valor de |erro| + U com a tolerância
            histórica na fase {phase}.
          </p>

          <div className="certificate-context">
            <section>
              <h3>Cliente e execução</h3>
              <dl className="certificate-facts">
                <div>
                  <dt>Cliente</dt>
                  <dd>{certificate.client || "—"}</dd>
                </div>
                <div>
                  <dt>Data da execução</dt>
                  <dd>{formatDateLabel(certificate.execution_date)}</dd>
                </div>
                <div>
                  <dt>Executante</dt>
                  <dd>{certificate.technician || "—"}</dd>
                </div>
                {certificate.company && (
                  <div>
                    <dt>Empresa</dt>
                    <dd>{certificate.company}</dd>
                  </div>
                )}
              </dl>
            </section>
            <section>
              <h3>Instrumento calibrado</h3>
              <dl className="certificate-facts">
                <div>
                  <dt>Descrição</dt>
                  <dd>{snapshot.description}</dd>
                </div>
                <div>
                  <dt>TAG / série</dt>
                  <dd>
                    {snapshot.tag} / {snapshot.serial_number || "—"}
                  </dd>
                </div>
                <div>
                  <dt>Fabricante / modelo</dt>
                  <dd>
                    {snapshot.manufacturer} / {snapshot.model}
                  </dd>
                </div>
                <div>
                  <dt>Faixa / grandeza</dt>
                  <dd>
                    {number(snapshot.range_min)} a {number(snapshot.range_max)}{" "}
                    {snapshot.unit}
                    {snapshot.variable && " · " + snapshot.variable}
                  </dd>
                </div>
                {snapshot.location && (
                  <div>
                    <dt>Local registrado</dt>
                    <dd>{snapshot.location}</dd>
                  </div>
                )}
              </dl>
            </section>
            <section>
              <h3>Padrão e rastreabilidade</h3>
              <dl className="certificate-facts">
                <div>
                  <dt>Padrão utilizado</dt>
                  <dd>
                    {certificate.standard ||
                      reference?.standard_description ||
                      "—"}
                  </dd>
                </div>
                <div>
                  <dt>Rastreabilidade</dt>
                  <dd>
                    {certificate.traceability || reference?.traceability || "—"}
                  </dd>
                </div>
                {reference && (
                  <>
                    <div>
                      <dt>Certificado / validade</dt>
                      <dd>
                        {reference.certificate_number} ·{" "}
                        {formatDateLabel(reference.valid_until)}
                      </dd>
                    </div>
                    <div>
                      <dt>Faixa e U do padrão</dt>
                      <dd>
                        {number(reference.range_min)} a{" "}
                        {number(reference.range_max)} {reference.unit} · ±
                        {number(reference.uncertainty)} {reference.unit}
                      </dd>
                    </div>
                  </>
                )}
                {reference?.exception && (
                  <div>
                    <dt>Exceção de validade</dt>
                    <dd>{reference.exception.reason}</dd>
                  </div>
                )}
              </dl>
            </section>
            <section>
              <h3>Método e condições</h3>
              <dl className="certificate-facts">
                <div>
                  <dt>Procedimento</dt>
                  <dd>{certificate.procedure || procedure?.title || "—"}</dd>
                </div>
                {procedure && (
                  <>
                    <div>
                      <dt>Método</dt>
                      <dd>{procedure.method}</dd>
                    </div>
                    <div>
                      <dt>Critério da revisão</dt>
                      <dd>{procedure.acceptance_criteria}</dd>
                    </div>
                  </>
                )}
                <div>
                  <dt>Temperatura / umidade</dt>
                  <dd>
                    {certificate.ambient_temperature || "—"} ·{" "}
                    {certificate.humidity || "—"}
                  </dd>
                </div>
              </dl>
            </section>
          </div>
          <CertificatePrintPlot certificate={certificate} phase={phase} />
        </section>

        <section className="certificate-analysis certificate-analysis-page">
          <header className="certificate-detail-heading">
            <strong>CalibSys</strong>
            <span>
              Certificado {certificate.certificate_number} · Instrumento{" "}
              {snapshot.tag}
            </span>
          </header>
          <CertificateCycleTable
            certificate={certificate}
            phase={phase}
            rows={rows}
          />
          <div className="certificate-detail-charts">
            <CertificateSummaryPlot
              certificate={certificate}
              rows={rows}
              mode="usage"
            />
            <CertificateSummaryPlot
              certificate={certificate}
              rows={rows}
              mode="hysteresis"
            />
          </div>

          <div className="certificate-context certificate-context-detail">
            <section>
              <h3>Resumo da decisão</h3>
              <dl className="certificate-facts">
                <div>
                  <dt>Maior |erro| + U</dt>
                  <dd>{number(certificate.max_error)}% da faixa</dd>
                </div>
                <div>
                  <dt>Tolerância histórica</dt>
                  <dd>±{number(snapshot.tolerance)}% da faixa</dd>
                </div>
                {uncertainty !== null && (
                  <div>
                    <dt>Maior incerteza U</dt>
                    <dd>
                      {number(uncertainty)} {snapshot.unit}
                      {coverageFactor !== undefined &&
                        " · k do procedimento: " + number(coverageFactor)}
                    </dd>
                  </div>
                )}
                {snapshot.frequency_months > 0 && (
                  <div>
                    <dt>Intervalo registrado</dt>
                    <dd>{snapshot.frequency_months} meses</dd>
                  </div>
                )}
                <div>
                  <dt>Resultado final</dt>
                  <dd>
                    {certificate.result === "Aprovado"
                      ? "Conforme"
                      : "Não conforme"}
                  </dd>
                </div>
              </dl>
            </section>
            {signature && (
              <CertificateIntegrity
                signature={signature}
                verificationLink={verificationLink}
              />
            )}
          </div>

          {initialRows.length > 0 && (
            <CertificateCycleTable
              certificate={certificate}
              phase="As Found"
              rows={initialRows}
            />
          )}
          {certificate.observations && (
            <p className="certificate-note">{certificate.observations}</p>
          )}
          <section
            className="certificate-endorsements"
            aria-label="Responsáveis pelo certificado"
          >
            <div>
              <p>Responsável pela execução</p>
              <span className="certificate-signature-line" aria-hidden="true" />
              <strong>{certificate.technician || "Não informado"}</strong>
              <span>
                Executado em {formatDateLabel(certificate.execution_date)}
              </span>
            </div>
            {signature && (
              <div>
                <p>Responsável pela emissão da revisão</p>
                <span
                  className="certificate-signature-line"
                  aria-hidden="true"
                />
                <strong>{signature.signer_name}</strong>
                <span>
                  {certificateSignerLabels[signature.signer_role]} · {issued}
                </span>
              </div>
            )}
          </section>
          <footer className="certificate-document-footer">
            Os resultados referem-se ao instrumento e às condições registradas
            nesta calibração.
          </footer>
        </section>
      </article>
    </Card>
  );
}
