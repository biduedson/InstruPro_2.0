"use client";

import Link from "next/link";
import { workspaceHref } from "@/lib/workspace-modules";
import { ArrowUpRight, MoreHorizontal } from "lucide-react";
import { Bar, BarChart, Cell, LabelList, Pie, PieChart, XAxis } from "recharts";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";

type MonthlyCalibration = {
  month: string;
  total: number;
  approved: number;
};

type Counts = {
  good: number;
  soon: number;
  overdue: number;
  empty: number;
};

const performanceConfig = {
  total: { label: "Realizadas", color: "var(--primary)" },
} satisfies ChartConfig;

const coverageConfig = {
  good: { label: "Em dia", color: "var(--success)" },
  soon: { label: "A vencer", color: "var(--warning)" },
  overdue: { label: "Vencidos", color: "var(--danger)" },
  empty: { label: "Sem registro", color: "var(--border)" },
  noInstruments: { label: "Sem instrumentos", color: "var(--border)" },
} satisfies ChartConfig;

export function CalibrationPerformanceChart({
  monthly,
  calibrationCount,
  reportHref,
}: {
  monthly: MonthlyCalibration[];
  calibrationCount: number;
  reportHref?: string;
}) {
  return (
    <Card className="min-w-0">
      <CardHeader>
        <CardTitle>
          <h2 className="font-bold">Calibrações por mês</h2>
        </CardTitle>
        <CardDescription>Volume de calibrações executadas</CardDescription>
      </CardHeader>
      <CardContent>
        <ChartContainer
          config={performanceConfig}
          className="aspect-auto h-44 w-full sm:h-48"
        >
          <BarChart
            accessibilityLayer
            data={monthly}
            margin={{ top: 24, right: 4, left: 4, bottom: 2 }}
          >
            <XAxis
              dataKey="month"
              axisLine={false}
              tickLine={false}
              tick={{ fontSize: 12, fill: "var(--muted-foreground)" }}
              dy={6}
            />
            <ChartTooltip
              cursor={{ fill: "var(--muted)" }}
              content={
                <ChartTooltipContent
                  labelFormatter={(label, payload) => {
                    const approved: unknown = payload[0]?.payload?.approved;
                    return typeof approved === "number"
                      ? `${label} · ${approved} aprovadas`
                      : label;
                  }}
                />
              }
            />
            <Bar
              isAnimationActive={false}
              dataKey="total"
              name="Realizadas"
              radius={[5, 5, 0, 0]}
              maxBarSize={50}
            >
              {monthly.map(({ month }, index) => (
                <Cell
                  key={month}
                  fill="var(--primary)"
                  fillOpacity={index === monthly.length - 1 ? 1 : 0.45}
                />
              ))}
              <LabelList
                dataKey="total"
                position="top"
                fill="var(--muted-foreground)"
                fontSize={11}
              />
            </Bar>
          </BarChart>
        </ChartContainer>
      </CardContent>
      <CardFooter className="mt-auto flex-wrap justify-between gap-2 text-sm text-muted-foreground">
        <span>
          <strong className="text-foreground">{calibrationCount}</strong>{" "}
          calibrações registradas
        </span>
        {reportHref && (
          <Button
            variant="link"
            size="sm"
            className="px-0"
            render={<Link href={reportHref} />}
          >
            Ver relatório <ArrowUpRight aria-hidden="true" />
          </Button>
        )}
      </CardFooter>
    </Card>
  );
}

export function ComplianceCard({
  counts,
  coverage,
  instrumentCount,
  scope,
}: {
  counts: Counts;
  coverage: number;
  instrumentCount: number;
  scope: string | null;
}) {
  const segments = [
    { key: "good", value: counts.good },
    { key: "soon", value: counts.soon },
    { key: "overdue", value: counts.overdue },
    { key: "empty", value: counts.empty },
  ] as const;
  const chartData = instrumentCount
    ? segments
    : [{ key: "noInstruments", value: 1 }];
  const legendConfig = {
    ...coverageConfig,
    ...Object.fromEntries(
      segments.map(({ key, value }) => [
        key,
        {
          ...coverageConfig[key],
          label: (
            <>
              {coverageConfig[key].label}{" "}
              <strong className="ml-auto font-mono text-foreground">
                {String(value).padStart(2, "0")}
              </strong>
            </>
          ),
        },
      ]),
    ),
  };
  const legend = segments.map(({ key }) => ({
    dataKey: key,
    value: coverageConfig[key].label,
    color: coverageConfig[key].color,
  }));

  return (
    <Card className="min-w-0">
      <CardHeader>
        <CardTitle>
          <h2 className="font-bold">Atendimento ao plano</h2>
        </CardTitle>
        <CardDescription>Distribuição atual dos instrumentos</CardDescription>
        <CardAction>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Ver planejamento"
            title="Ver planejamento"
            render={<Link href={workspaceHref("/planejamento", scope)} />}
          >
            <MoreHorizontal aria-hidden="true" />
          </Button>
        </CardAction>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="relative">
          <ChartContainer
            config={legendConfig}
            className="aspect-auto h-[239px] w-full"
          >
            <PieChart accessibilityLayer>
              <Pie
                isAnimationActive={false}
                data={chartData}
                innerRadius={61}
                outerRadius={73}
                paddingAngle={instrumentCount ? 3 : 0}
                dataKey="value"
                startAngle={90}
                endAngle={-270}
                stroke="none"
              >
                {chartData.map(({ key }) => (
                  <Cell key={key} fill={`var(--color-${key})`} />
                ))}
              </Pie>
              <ChartLegend
                height={76}
                content={() => (
                  <ChartLegendContent
                    payload={legend}
                    className="grid grid-cols-2 gap-x-3 gap-y-2 text-xs"
                  />
                )}
              />
            </PieChart>
          </ChartContainer>
          <div className="pointer-events-none absolute inset-x-0 top-0 flex h-[163px] flex-col items-center justify-center">
            <strong
              data-dashboard-coverage
              className="font-mono text-3xl font-semibold tabular-nums"
            >
              {coverage}%
            </strong>
            <span className="text-[13px] text-muted-foreground">
              do plano atendido
            </span>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
