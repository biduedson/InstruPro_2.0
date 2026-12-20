import { guardPercent, type Certificate } from "../_lib/certificate-data";
import {
  getHysteresis,
  type MeasurementRow,
} from "../_lib/certificate-measurements";
import { certificateNumber as number } from "../_lib/certificate-metrics";

type Props = {
  certificate: Certificate;
  rows: MeasurementRow[];
  mode: "usage" | "hysteresis";
};

export function CertificateSummaryPlot({ certificate, rows, mode }: Props) {
  const { snapshot } = certificate;
  const usage = mode === "usage";
  const span = snapshot.range_max - snapshot.range_min;
  const limit = usage ? snapshot.tolerance : 0;
  const values = rows.map((row) =>
    usage
      ? [
          row.ascending && guardPercent(row.ascending, snapshot),
          row.descending && guardPercent(row.descending, snapshot),
        ]
      : [getHysteresis(row, span)],
  );
  if (
    !values.some((series) => series.some((value) => typeof value === "number"))
  )
    return null;
  const peak = Math.max(
    0,
    ...values.flatMap((series) => series.map((value) => value ?? 0)),
  );
  const max = (Math.max(limit, peak) || 1) * 1.16;
  const left = 37;
  const right = 310;
  const bottom = 121;
  const y = (value: number) => bottom - (103 * value) / max;
  const width = (right - left) / rows.length;
  const bar = Math.min(17, width * (usage ? 0.3 : 0.55));
  const title = usage ? "Uso da tolerância por ponto" : "Histerese por ponto";

  return (
    <figure className="certificate-summary-plot">
      <figcaption>
        <strong>{title}</strong>
        <span>
          {usage
            ? "|erro| + U em % da faixa"
            : "|ascendente − descendente| em % da faixa"}
        </span>
      </figcaption>
      <svg
        viewBox="0 0 322 150"
        role="img"
        aria-label={title}
        fontFamily="inherit"
        fontSize="9"
        fill="#47586e"
      >
        {[0, max / 3, (2 * max) / 3, max].map((tick) => (
          <g key={tick}>
            <line
              x1={left}
              x2={right}
              y1={y(tick)}
              y2={y(tick)}
              stroke="#d5e1ed"
            />
            <text x={left - 6} y={y(tick) + 3} textAnchor="end">
              {number(Math.round(tick * 1000) / 1000)}
            </text>
          </g>
        ))}
        {limit > 0 && (
          <line
            x1={left}
            x2={right}
            y1={y(limit)}
            y2={y(limit)}
            stroke="#247955"
            strokeDasharray="4 3"
          />
        )}
        {values.map((series, index) => {
          const center = left + width * (index + 0.5);
          return (
            <g key={index}>
              {series.map(
                (value, side) =>
                  typeof value === "number" && (
                    <rect
                      key={side}
                      x={
                        center +
                        (side === 0 && usage ? -bar : usage ? 0 : -bar / 2)
                      }
                      y={y(value)}
                      width={bar - 1}
                      height={Math.max(0.8, bottom - y(value))}
                      fill={
                        usage && side === 1
                          ? "#007a83"
                          : !usage && value !== peak
                            ? "#93abc2"
                            : "#143455"
                      }
                    >
                      <title>{`${number(rows[index].reference)} ${snapshot.unit} · ${number(value)}% da faixa`}</title>
                    </rect>
                  ),
              )}
              {(index === 0 ||
                index === rows.length - 1 ||
                rows.length <= 7) && (
                <text x={center} y="139" textAnchor="middle">
                  {number(
                    span > 0
                      ? Math.round(
                          ((rows[index].reference - snapshot.range_min) * 100) /
                            span,
                        )
                      : 0,
                  )}
                  %
                </text>
              )}
            </g>
          );
        })}
      </svg>
      <div className="certificate-plot-legend">
        {usage ? (
          <>
            <span>■ Ascendente</span>
            <span>◆ Descendente</span>
            <span>┄ Tolerância · {number(limit)}%</span>
          </>
        ) : (
          <span>Maior histerese · {number(peak)}% da faixa</span>
        )}
      </div>
    </figure>
  );
}
