"use client";

import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts";
import {
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";
import type { ReportSection } from "../_lib/report-model";

const config = {
  approved: { label: "Aprovadas", color: "var(--success)" },
  rejected: { label: "Reprovadas", color: "var(--danger)" },
} satisfies ChartConfig;

export function ReportMonthlyChart({ rows }: { rows: ReportSection["rows"] }) {
  const data = rows.flatMap(([month, , approved, rejected]) =>
    typeof month === "string" &&
    typeof approved === "number" &&
    typeof rejected === "number"
      ? [{ month, approved, rejected }]
      : [],
  );
  if (!data.length) return null;

  return (
    <figure
      aria-labelledby="report-monthly-chart"
      className="min-w-0 space-y-2"
    >
      <figcaption id="report-monthly-chart" className="font-medium">
        Resultados por mês
      </figcaption>
      <div className="overflow-x-auto">
        <ChartContainer
          config={config}
          className="h-56 w-full aspect-auto"
          style={{ minWidth: Math.max(0, data.length * 74) }}
        >
          <BarChart accessibilityLayer data={data} barSize={36}>
            <CartesianGrid vertical={false} />
            <XAxis
              dataKey="month"
              tickLine={false}
              axisLine={false}
              tickMargin={8}
            />
            <YAxis
              allowDecimals={false}
              tickLine={false}
              axisLine={false}
              width={36}
            />
            <ChartTooltip content={<ChartTooltipContent />} />
            <ChartLegend content={<ChartLegendContent />} />
            <Bar
              dataKey="approved"
              fill="var(--color-approved)"
              stackId="results"
            />
            <Bar
              dataKey="rejected"
              fill="var(--color-rejected)"
              stackId="results"
            />
          </BarChart>
        </ChartContainer>
      </div>
    </figure>
  );
}
