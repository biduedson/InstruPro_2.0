import type { CertificatePoint, CurvePoint } from "../_lib/certificate-data";

type Props = {
  curve: CurvePoint[];
  phase: CertificatePoint["phase"];
};

const directions = [
  { key: "ascending", label: "Ascendente", color: "var(--primary)" },
  { key: "descending", label: "Descendente", color: "var(--warning)" },
] as const;

export function CertificateErrorCurve({ curve, phase }: Props) {
  const series = directions.map((direction) => ({
    ...direction,
    points: curve.flatMap((point) => {
      const value = point[direction.key];
      return value === null ? [] : [{ reference: point.reference, value }];
    }),
  })).filter((direction) => direction.points.length > 0);
  const values = series.flatMap((direction) => direction.points.map((point) => point.value));
  const firstReference = curve[0]?.reference ?? 0;
  const span = (curve.at(-1)?.reference ?? firstReference) - firstReference;
  const minPoint = Math.min(...values, 0);
  const maxPoint = Math.max(...values, 0);
  const x = (reference: number) => span === 0 ? 150 : 10 + 280 * (reference - firstReference) / span;
  const y = (value: number) => minPoint === maxPoint ? 85 : 150 - 130 * (value - minPoint) / (maxPoint - minPoint);

  return (
    <div>
      <h3 className="mb-3 text-sm font-semibold">Curva de erros · fase {phase}</h3>
      <svg viewBox="0 0 300 170" className="w-full" role="img" aria-label="Curva de erro médio por sentido">
        <line x1="10" y1={y(0)} x2="290" y2={y(0)} stroke="var(--border)" strokeWidth="1" />
        {series.map(({ key, color, points }) => (
          <g key={key}>
            <polyline fill="none" stroke={color} strokeWidth="2" points={points.map((point) => `${x(point.reference)},${y(point.value)}`).join(" ")} />
            {points.map((point) => (
              <circle key={point.reference} cx={x(point.reference)} cy={y(point.value)} r="2" fill={color} />
            ))}
          </g>
        ))}
      </svg>
      <div className="mt-2 flex gap-4 text-xs text-muted-foreground">
        {series.map(({ key, label }) => <span key={key}>— {label}</span>)}
      </div>
    </div>
  );
}
