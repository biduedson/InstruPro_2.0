import type { CertificatePoint, CurvePoint } from "../_lib/certificate-data";

type Props = {
  curve: CurvePoint[];
  phase: CertificatePoint["phase"];
};

export function CertificateErrorCurve({ curve, phase }: Props) {
  const maxReference = Math.max(...curve.map((point) => point.reference), 0);
  const minPoint = Math.min(...curve.map((point) => Math.min(point.ascending, point.descending)), 0);
  const maxPoint = Math.max(...curve.map((point) => Math.max(point.ascending, point.descending)), 0);
  const range = maxPoint - minPoint || 1;
  const x = (value: number) => (280 / Math.max(maxReference || 1, 1)) * value;
  const y = (value: number) => 70 - ((value - minPoint) / range) * 140;

  return (
    <div>
      <h3 className="mb-3 text-sm font-semibold">Curva de erros · fase {phase}</h3>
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
  );
}
