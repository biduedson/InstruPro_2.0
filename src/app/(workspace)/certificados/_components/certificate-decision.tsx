import { Check, X } from "lucide-react";
import type { Certificate } from "../_lib/certificate-data";
import { certificateNumber as number } from "../_lib/certificate-metrics";

const toleranceFormat = new Intl.NumberFormat("pt-BR", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 6,
});

export function CertificateDecision({
  certificate,
}: {
  certificate: Certificate;
}) {
  const approved = certificate.result === "Aprovado";
  const tolerance = certificate.snapshot.tolerance;
  const usage =
    tolerance > 0 ? (100 * certificate.max_error) / tolerance : null;
  const margin = tolerance - certificate.max_error;
  const Icon = approved ? Check : X;

  return (
    <section
      className="certificate-decision"
      data-result={approved ? "approved" : "failed"}
      aria-label="Resumo da decisão"
    >
      <div className="certificate-decision-grid">
        <div className="certificate-decision-status">
          <Icon aria-hidden="true" />
          <strong>{approved ? "Conforme" : "Não conforme"}</strong>
        </div>
        <div>
          <strong>{toleranceFormat.format(certificate.max_error)}%</strong>
          <span>Maior |erro| + U da faixa</span>
        </div>
        <div>
          <strong>±{toleranceFormat.format(tolerance)}%</strong>
          <span>Tolerância histórica</span>
        </div>
        <div>
          <strong>{usage === null ? "—" : number(usage) + "%"}</strong>
          <span>Uso da tolerância</span>
        </div>
      </div>
      {usage !== null && (
        <div className="certificate-usage">
          <div className="certificate-usage-label">
            <span>Uso da tolerância</span>
            <span>
              {margin < 0 ? "Excesso" : "Margem"} de{" "}
              {toleranceFormat.format(Math.abs(margin))} p.p. da faixa
            </span>
          </div>
          <div className="certificate-usage-track" aria-hidden="true">
            <div style={{ width: Math.min(100, usage) + "%" }} />
          </div>
          <div className="certificate-usage-scale">
            <span>0%</span>
            <span>100% · limite</span>
          </div>
        </div>
      )}
    </section>
  );
}
