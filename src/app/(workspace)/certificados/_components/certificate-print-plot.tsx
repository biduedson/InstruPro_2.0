import type { Certificate } from "../_lib/certificate-data";
import { guardPercent } from "../_lib/certificate-data";
import { certificateNumber } from "../_lib/certificate-metrics";

type Props = { certificate: Certificate; phase: "As Found" | "As Left" };

const left = 64;
const right = 672;
const top = 24;
const bottom = 262;

export function CertificatePrintPlot({ certificate, phase }: Props) {
  const {
    range_min: minimum,
    range_max: maximum,
    tolerance,
    unit,
  } = certificate.snapshot;
  const span = maximum - minimum;
  const points = certificate.points.filter((point) => point.phase === phase);
  if (span <= 0 || !points.length) return null;

  const data = points.map((point) => ({
    ...point,
    error: ((point.indicated - point.reference) * 100) / span,
    uncertaintyPercent: (point.uncertainty * 100) / span,
    guarded: guardPercent(point, certificate.snapshot),
  }));
  const worst = Math.max(...data.map((point) => point.guarded));
  const maxMagnitude = Math.max(
    tolerance,
    ...data.map((point) => Math.abs(point.error) + point.uncertaintyPercent),
  );
  const extent = (maxMagnitude || 1) * 1.12;
  const x = (value: number) =>
    left + ((value - minimum) * (right - left)) / span;
  const y = (value: number) =>
    (top + bottom) / 2 - (value * (bottom - top)) / (2 * extent);
  const references = Array.from(
    { length: 5 },
    (_, index) => minimum + (span * index) / 4,
  );
  const scale = tolerance || maxMagnitude || 1;
  const levels = [-scale, -scale / 2, 0, scale / 2, scale];

  return (
    <figure className="certificate-plot">
      <figcaption>
        <strong>Erro por ponto de calibração</strong>
        <span>
          Erro = indicação − referência. As barras mostram ± U. Fase {phase}.
        </span>
      </figcaption>
      <svg
        viewBox="0 0 700 316"
        role="img"
        aria-label={`Erro por ponto, com tolerância de ±${certificateNumber(tolerance)}% da faixa`}
        fontFamily="inherit"
        fontSize="10"
        fill="#47586e"
      >
        {tolerance > 0 && (
          <rect
            x={left}
            y={y(tolerance)}
            width={right - left}
            height={y(-tolerance) - y(tolerance)}
            fill="#e1f2e9"
          />
        )}
        {levels.map((level) => (
          <g key={level}>
            <line
              x1={left}
              x2={right}
              y1={y(level)}
              y2={y(level)}
              stroke={
                Math.abs(level) === tolerance && tolerance > 0
                  ? "#247955"
                  : level === 0
                    ? "#8394a9"
                    : "#cbd9e6"
              }
              strokeDasharray={
                Math.abs(level) === tolerance && tolerance > 0
                  ? "5 3"
                  : undefined
              }
            />
            <text x={left - 9} y={y(level) + 3} textAnchor="end">
              {certificateNumber(level)}
            </text>
          </g>
        ))}
        {references.map((reference) => (
          <g key={reference}>
            <line
              x1={x(reference)}
              x2={x(reference)}
              y1={top}
              y2={bottom}
              stroke="#cbd9e6"
            />
            <text x={x(reference)} y="280" textAnchor="middle">
              {certificateNumber(reference)} {unit}
            </text>
          </g>
        ))}
        <text transform="translate(15 143) rotate(-90)" textAnchor="middle">
          Erro (% da faixa)
        </text>
        <text x={(left + right) / 2} y="302" textAnchor="middle">
          Referência ({unit})
        </text>
        {data.map((point, index) => {
          const ascending = point.cycle === "Ascendente";
          const ink = ascending ? "#143455" : "#007a83";
          const horizontal = x(point.reference) + (ascending ? -4 : 4);
          const vertical = y(point.error);
          const upper = y(point.error + point.uncertaintyPercent);
          const lower = y(point.error - point.uncertaintyPercent);
          return (
            <g key={index} stroke={ink}>
              <title>{`${point.cycle} · ${certificateNumber(point.reference)} ${unit} · erro ${certificateNumber(point.error)}% · U ${certificateNumber(point.uncertainty)} ${unit}`}</title>
              <path
                d={`M ${horizontal} ${upper} V ${lower} M ${horizontal - 4} ${upper} h 8 M ${horizontal - 4} ${lower} h 8`}
                fill="none"
              />
              {ascending ? (
                <circle
                  cx={horizontal}
                  cy={vertical}
                  r="4"
                  fill={ink}
                  stroke="#fff"
                />
              ) : (
                <path
                  d={`M ${horizontal} ${vertical - 4} l 4 4 -4 4 -4 -4 Z`}
                  fill="#fff"
                  strokeWidth="1.7"
                />
              )}
              {Math.abs(point.guarded - worst) < 1e-10 && (
                <circle
                  cx={horizontal}
                  cy={vertical}
                  r="8"
                  fill="none"
                  stroke="#ac5b0d"
                  strokeWidth="1.5"
                />
              )}
            </g>
          );
        })}
      </svg>
      <div className="certificate-plot-legend">
        <span>● Ascendente</span>
        <span>◇ Descendente</span>
        <span>± U · Incerteza</span>
        <span>┄ Limites de tolerância</span>
        <span>◯ Pior caso · {certificateNumber(worst)}% da faixa</span>
      </div>
    </figure>
  );
}
