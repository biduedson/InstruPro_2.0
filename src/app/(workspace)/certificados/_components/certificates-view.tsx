"use client";

import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import { Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatDateLabel } from "@/types/calibration";
import type { CalibrationRecord } from "@/app/_actions/calibration-actions";
import { buildCurve, guardPercent, parseCertificate, type Certificate } from "../_lib/certificate-data";

export function CertificatesView({
  calibrations,
  selectedId,
  errorMessage,
}: {
  calibrations: CalibrationRecord[];
  selectedId: string;
  errorMessage: string | null;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const id = searchParams.get("id") ?? selectedId;
  const certificates = calibrations.flatMap((record) => {
    const parsed = parseCertificate(record);
    return parsed ? [parsed] : [];
  });
  const certificate = certificates.find((item) => item.id === id);

  function select(nextId: string) {
    router.push(nextId ? `/certificados?id=${encodeURIComponent(nextId)}` : "/certificados");
  }

  return (
    <div className="dashboard-page">
      <div className="dashboard-page-heading">
        <div>
          <p className="dashboard-eyebrow">CALIBSYS</p>
          <h1>Certificados de calibração</h1>
          <p className="dashboard-subtitle">Documentação técnica, rastreabilidade e resultados consolidados.</p>
        </div>
        {certificate && (
          <Button type="button" onClick={() => window.print()}>
            <Printer aria-hidden="true" />
            Exportar PDF
          </Button>
        )}
      </div>

      {errorMessage && <div className="dashboard-empty" role="alert">{errorMessage}</div>}

      <section className="dashboard-panel no-print">
        <div className="dashboard-panel-head">
          <div><h2>Selecionar certificado</h2><p>{certificates.length} calibrações registradas.</p></div>
        </div>
        <select
          aria-label="Selecionar certificado"
          value={id}
          onChange={(event) => select(event.target.value)}
          className="mt-4 w-full rounded-md border border-border bg-background px-3 py-2 text-sm focus-visible:ring-2 focus-visible:ring-ring"
        >
          <option value="">Selecione um certificado</option>
          {certificates.map((item) => (
            <option key={item.id} value={item.id}>{item.certificate_number} · {item.snapshot.tag}</option>
          ))}
        </select>
        {certificate && (
          <button type="button" className="dashboard-inline-link mt-3" onClick={() => select("")}>
            Ver todos os certificados
          </button>
        )}
      </section>

      {certificate ? (
        <CertificateDocument certificate={certificate} />
      ) : certificates.length ? (
        <CertificateList certificates={certificates} onSelect={select} />
      ) : !errorMessage ? (
        <div className="dashboard-empty">
          <p>Seus certificados aparecerão aqui.</p>
          <p className="mt-1">Registre uma calibração para gerar o primeiro certificado.</p>
          <Button className="mt-4" render={<Link href="/calibracoes" />}>Nova calibração</Button>
        </div>
      ) : null}
    </div>
  );
}

function CertificateList({ certificates, onSelect }: { certificates: Certificate[]; onSelect: (id: string) => void }) {
  return (
    <section className="dashboard-table-section">
      <div className="dashboard-panel-head">
        <h2>Certificados disponíveis <span className="dashboard-count">{certificates.length} registros</span></h2>
      </div>
      <div className="dashboard-table-frame">
        <div className="dashboard-table-scroll">
          <table className="dashboard-table">
            <thead><tr><th>Certificado</th><th>TAG</th><th>Variável</th><th>Data</th><th>Executante</th><th>Resultado</th><th><span className="sr-only">Abrir</span></th></tr></thead>
            <tbody>
              {certificates.map((certificate) => {
                const approved = certificate.result === "Aprovado";
                return (
                  <tr key={certificate.id}>
                    <td>{certificate.certificate_number}</td>
                    <td>{certificate.snapshot.tag}</td>
                    <td>{certificate.snapshot.variable}</td>
                    <td>{formatDateLabel(certificate.execution_date)}</td>
                    <td>{certificate.technician}</td>
                    <td><span className={`dashboard-status ${approved ? "dashboard-status-success" : "dashboard-status-danger"}`}>{certificate.result}</span></td>
                    <td><button type="button" className="dashboard-inline-link" onClick={() => onSelect(certificate.id)}>Ver</button></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <div className="dashboard-table-foot"><span>Selecione um certificado para abrir o documento.</span><span>{certificates.length} resultados</span></div>
      </div>
    </section>
  );
}

function CertificateDocument({ certificate }: { certificate: Certificate }) {
  const { phase, curve } = buildCurve(certificate);
  const phasePoints = curve.length ? phase : "As Found";
  const maxReference = Math.max(...curve.map((point) => point.reference), 0);
  const minPoint = Math.min(...curve.map((point) => Math.min(point.ascending, point.descending)), 0);
  const maxPoint = Math.max(...curve.map((point) => Math.max(point.ascending, point.descending)), 0);
  const range = maxPoint - minPoint || 1;
  const x = (value: number) => (280 / Math.max(maxReference || 1, 1)) * value;
  const y = (value: number) => 70 - ((value - minPoint) / range) * 140;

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

      <div>
        <h3 className="mb-3 text-sm font-semibold">Curva de erros · fase {phasePoints}</h3>
        <svg viewBox="0 0 300 170" className="w-full" role="img" aria-label="Curva de erros ascendentes e descendentes">
          <line x1="10" y1={y(0)} x2="290" y2={y(0)} stroke="var(--border)" strokeWidth="1" />
          {curve.length > 1 && (
            <>
              <polyline fill="none" stroke="var(--primary)" strokeWidth="2" points={curve.map((point) => `${10 + x(point.reference)},${y(point.ascending)}`).join(" ")} />
              <polyline fill="none" stroke="var(--warning)" strokeWidth="2" points={curve.map((point) => `${10 + x(point.reference)},${y(point.descending)}`).join(" ")} />
            </>
          )}
        </svg>
        <div className="mt-2 flex gap-4 text-xs text-muted-foreground"><span>— Ascendente</span><span>— Descendente</span></div>
      </div>

      <div className="dashboard-table-frame">
        <div className="dashboard-table-scroll">
          <table className="dashboard-table">
            <thead><tr><th>Fase</th><th>Ciclo</th><th>Ponto (%)</th><th>Referência</th><th>Indicação</th><th>Erro</th><th>U</th><th>|erro| + U (% span)</th><th>Resultado do ponto</th></tr></thead>
            <tbody>
              {certificate.points.map((point, index) => {
                const span = certificate.snapshot.range_max - certificate.snapshot.range_min;
                const guard = guardPercent(point, certificate.snapshot);
                const approved = guard <= certificate.snapshot.tolerance;
                return (
                  <tr key={`${certificate.id}-${index}`}>
                    <td>{point.phase}</td><td>{point.cycle}</td>
                    <td>{Math.round(((point.reference - certificate.snapshot.range_min) / span) * 100)}%</td>
                    <td>{point.reference}</td><td>{point.indicated}</td>
                    <td>{(point.indicated - point.reference).toFixed(4)}</td><td>{point.uncertainty}</td>
                    <td>{guard.toFixed(3)}</td>
                    <td><span className={`dashboard-status ${approved ? "dashboard-status-success" : "dashboard-status-danger"}`}>{approved ? "Aprovado" : "Reprovado"}</span></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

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
