"use client";

import { CartesianGrid, Line, LineChart, ReferenceArea, ReferenceLine, XAxis, YAxis } from "recharts";
import { ChartContainer, ChartLegend, ChartLegendContent, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart";
import type { CurvePoint } from "../_lib/certificate-data";
import { CertificatePrintPlot } from "./certificate-print-plot";

type Props = {
  curve: CurvePoint[];
  mode: "indication" | "error";
  unit: string;
  span: number;
  tolerance: number;
};

const config = {
  ideal: { label: "Ideal", color: "#64748b" },
  ascending: { label: "Ascendente", color: "#1d5baf" },
  descending: { label: "Descendente", color: "#007d83" },
} satisfies ChartConfig;

const number = new Intl.NumberFormat("pt-BR", { maximumSignificantDigits: 6 });

export function CertificateCurveChart({ curve, mode, unit, span, tolerance }: Props) {
  const isError = mode === "error";
  const title = isError ? "Erro por ponto" : "Curva metrológica";
  const label = isError ? "Erro (% da faixa)" : "Indicação (" + unit + ")";
  const hasTolerance = Number.isFinite(tolerance) && tolerance >= 0;
  const limit = hasTolerance ? tolerance : 0;
  const data = curve.map((point) => ({
    reference: point.reference,
    ideal: point.reference,
    ascending: isError || point.ascending === null ? point.ascending : point.reference + point.ascending * span / 100,
    descending: isError || point.descending === null ? point.descending : point.reference + point.descending * span / 100,
  }));
  const series = (["ascending", "descending"] as const).filter((key) => data.some((point) => point[key] !== null));
  if (!series.length) return null;

  return (
    <figure className="min-w-0 break-inside-avoid space-y-2 rounded-lg border border-border bg-card p-3 print:p-2">
      <figcaption className="font-semibold leading-tight">{title}<span className="block pt-1 text-xs font-normal text-muted-foreground">{label}</span></figcaption>
      <ChartContainer config={config} className="aspect-auto h-60 w-full print:hidden">
        <LineChart accessibilityLayer data={data} margin={{ top: 8, right: 16, bottom: 16 }}>
          <CartesianGrid vertical={false} />
          <XAxis dataKey="reference" type="number" domain={["dataMin", "dataMax"]}
            tickFormatter={(value: number) => number.format(value)} tick={{ fontSize: 10 }}
            label={{ value: "Referência (" + unit + ")", position: "insideBottom", offset: -10, fontSize: 10 }} />
          <YAxis width={44} tick={{ fontSize: 10 }} tickFormatter={(value: number) => number.format(value)}
            domain={!isError ? ["auto", "auto"] : [
              (min: number) => Math.min(0, min, -limit) * 1.1,
              (max: number) => Math.max(0, max, limit) * 1.1,
            ]} />
          {isError && hasTolerance && <ReferenceArea y1={-limit} y2={limit} fill="#b9dfef" fillOpacity={0.35} />}
          {isError && <ReferenceLine y={0} stroke="#64748b" />}
          {isError && hasTolerance && limit > 0 && <>
            <ReferenceLine y={limit} stroke="#a65916" strokeDasharray="3 3" />
            <ReferenceLine y={-limit} stroke="#a65916" strokeDasharray="3 3" />
          </>}
          <ChartTooltip content={<ChartTooltipContent />} />
          <ChartLegend content={<ChartLegendContent className="flex-wrap gap-x-3 pt-1 text-[10px]" />} />
          {!isError && <Line dataKey="ideal" stroke="var(--color-ideal)" strokeDasharray="4 4" dot={false} isAnimationActive={false} />}
          {series.map((key) => (
            <Line key={key} dataKey={key} stroke={"var(--color-" + key + ")"} strokeWidth={2}
              strokeDasharray={key === "descending" ? "5 3" : undefined} dot={{ r: key === "ascending" ? 3 : 2 }}
              isAnimationActive={false} />
          ))}
        </LineChart>
      </ChartContainer>
      <CertificatePrintPlot curve={curve} mode={mode} span={span} unit={unit} tolerance={tolerance} />
      {isError && hasTolerance && <p className="text-[10px] text-muted-foreground">Faixa sombreada: tolerância de ±{number.format(limit)}%. Decisão: consulte a tabela com |erro| + U.</p>}
    </figure>
  );
}
