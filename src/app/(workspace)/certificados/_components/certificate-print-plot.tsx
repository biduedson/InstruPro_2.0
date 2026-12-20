import type { CurvePoint } from "../_lib/certificate-data";

type Props = {
  curve: CurvePoint[];
  mode: "indication" | "error";
  unit: string;
  span: number;
  tolerance: number;
};

const palette = { ideal: "#64748b", ascending: "#1d5baf", descending: "#007d83" };
const sides = ["ascending", "descending"] as const;
const number = new Intl.NumberFormat("pt-BR", { maximumSignificantDigits: 4 });
const left = 38;
const right = 308;
const top = 10;
const bottom = 146;

export function CertificatePrintPlot({ curve, mode, span, unit, tolerance }: Props) {
  const isError = mode === "error";
  const limit = Number.isFinite(tolerance) && tolerance >= 0 ? tolerance : 0;
  const data = curve.map((point) => ({
    ...point,
    ascending: isError || point.ascending === null ? point.ascending : point.reference + point.ascending * span / 100,
    descending: isError || point.descending === null ? point.descending : point.reference + point.descending * span / 100,
  }));
  const xMin = data[0]?.reference ?? 0;
  const xMax = data.at(-1)?.reference ?? xMin;
  const values = data.flatMap((point) => [point.ascending, point.descending].filter((item) => item !== null));
  const low = Math.min(...values, isError ? -limit : xMin);
  const high = Math.max(...values, isError ? limit : xMax);
  const padding = (high - low || 1) * 0.08;
  const yMin = low - padding;
  const yMax = high + padding;
  const x = (value: number) => xMin === xMax ? (left + right) / 2 : left + 4 + (value - xMin) * (right - left - 8) / (xMax - xMin);
  const y = (value: number) => bottom - (value - yMin) * (bottom - top) / (yMax - yMin);
  const references = [0, 1, 2, 3, 4].map((step) => xMin + (xMax - xMin) * step / 4);
  const rawStep = (high - low || 1) / 4;
  const magnitude = 10 ** Math.floor(Math.log10(rawStep));
  const step = ([1, 2, 2.5, 5, 10].find((candidate) => candidate * magnitude >= rawStep) ?? 10) * magnitude;
  const first = Math.ceil(low / step);
  const last = Math.floor(high / step);
  const levels = isError && limit > 0
    ? [-limit, -limit / 2, 0, limit / 2, limit]
    : Array.from({ length: Math.max(0, last - first + 1) }, (_, index) => (first + index) * step);
  const activeSides = sides.filter((key) => data.some((point) => point[key] !== null));

  return (
    <svg className="hidden w-full print:block" viewBox="0 0 320 191" aria-hidden="true"
      fontFamily="inherit" fontSize="9" fill="#47586e">
      {isError && limit > 0 && <>
        <rect x={left} y={y(limit)} width={right - left} height={y(-limit) - y(limit)} fill="#e7f3f8" />
        {[-limit, limit].map((value) => <line key={value} x1={left} x2={right} y1={y(value)} y2={y(value)} stroke="#a65916" strokeDasharray="3 3" />)}
      </>}
      {[...new Set(levels)].map((value) => (
        <g key={value}>
          {(!isError || Math.abs(value) !== limit || limit === 0) && <line x1={left} x2={right} y1={y(value)} y2={y(value)} stroke={isError && value === 0 ? "#8495a8" : "#dbe4ee"} />}
          <text x={left - 5} y={y(value)} dominantBaseline="central" textAnchor="end">{number.format(value)}</text>
        </g>
      ))}
      <path d={`M ${left} ${top} V ${bottom} H ${right}`} fill="none" stroke="#9aacbf" />
      {[...new Set(references)].map((value) => <text key={value} x={x(value)} y={bottom + 12} textAnchor="middle">{number.format(value)}</text>)}
      <text x={(left + right) / 2} y={bottom + 24} textAnchor="middle">Referência ({unit})</text>
      {!isError && <line x1={x(xMin)} x2={x(xMax)} y1={y(xMin)} y2={y(xMax)} stroke={palette.ideal} strokeDasharray="3 3" />}
      {activeSides.map((key) => {
        const ink = palette[key];
        const samples = data.flatMap((point) => point[key] === null ? [] : [{ reference: point.reference, value: point[key] }]);
        const path = data.map((point, index) => point[key] === null ? "" :
          `${index > 0 && data[index - 1][key] !== null ? "L" : "M"} ${x(point.reference)} ${y(point[key])}`).join(" ");
        return (
          <g key={key}>
            <path d={path} stroke={ink} strokeWidth="1.8" strokeDasharray={key === "descending" ? "5 3" : undefined} fill="none" />
            {samples.map(({ reference, value }) => key === "ascending"
              ? <circle key={reference} cx={x(reference)} cy={y(value)} r="3" fill="white" stroke={ink} strokeWidth="1.4" />
              : <rect key={reference} x={x(reference) - 2.1} y={y(value) - 2.1} width="4.2" height="4.2" fill={ink} />)}
          </g>
        );
      })}
      {activeSides.includes("ascending") && <text x="51" y="185" fill={palette.ascending}>● Ascendente</text>}
      {activeSides.includes("descending") && <text x="142" y="185" fill={palette.descending}>■ Descendente</text>}
      {!isError && <text x="236" y="185" fill={palette.ideal}>– – Ideal</text>}
    </svg>
  );
}
