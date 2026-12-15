"use client";

import { CartesianGrid, Line, LineChart, ReferenceLine, XAxis, YAxis } from "recharts";
import { ChartContainer, ChartLegend, ChartLegendContent, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart";
import type { CertificatePoint, CurvePoint } from "../_lib/certificate-data";

type Props = {
  curve: CurvePoint[];
  phase: CertificatePoint["phase"];
  unit: string;
};

const config = {
  ascending: { label: "Ascendente", color: "var(--primary)" },
  descending: { label: "Descendente", color: "var(--warning)" },
} satisfies ChartConfig;

const number = new Intl.NumberFormat("pt-BR", { maximumSignificantDigits: 6 });

export function CertificateErrorCurve({ curve, phase, unit }: Props) {
  const series = (["ascending", "descending"] as const).filter((key) => curve.some((point) => point[key] !== null));

  return (
    <figure className="min-w-0 space-y-3 break-inside-avoid" aria-labelledby="certificate-curve">
      <figcaption id="certificate-curve" className="text-sm font-semibold">Curva de erros · fase {phase}</figcaption>
      {series.length > 0 && (
        <ChartContainer config={config} className="aspect-auto h-56 w-full print:h-40">
          <LineChart accessibilityLayer data={curve} margin={{ right: 24, bottom: 14 }}>
            <CartesianGrid vertical={false} />
            <XAxis dataKey="reference" type="number" domain={["dataMin", "dataMax"]} tickFormatter={(value: number) => number.format(value)}
              label={{ value: "Referência (" + unit + ")", position: "insideBottom", offset: -8 }} />
            <YAxis width={66} domain={[(min: number) => Math.min(0, min), (max: number) => Math.max(0, max)]}
              tickFormatter={(value: number) => number.format(value)} />
            <ReferenceLine y={0} stroke="var(--muted-foreground)" />
            <ChartTooltip content={<ChartTooltipContent labelFormatter={(value) => typeof value === "number" ? "Referência: " + number.format(value) + " " + unit : value} />} />
            <ChartLegend content={<ChartLegendContent />} />
            {series.map((key) => <Line key={key} dataKey={key} stroke={"var(--color-" + key + ")"} strokeWidth={2}
              type="linear" connectNulls dot={{ r: 3 }} isAnimationActive={false} />)}
          </LineChart>
        </ChartContainer>
      )}
    </figure>
  );
}
