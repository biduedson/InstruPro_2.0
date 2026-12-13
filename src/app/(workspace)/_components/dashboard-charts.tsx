"use client";

import Link from "next/link";
import { ArrowUpRight, MoreHorizontal } from "lucide-react";
import { Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, XAxis, YAxis } from "recharts";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart";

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
  approved: { label: "Aprovadas", color: "var(--success)" },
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
}: {
  monthly: MonthlyCalibration[];
  calibrationCount: number;
}) {
  return (
    <Card className="min-w-0">
      <CardHeader className="gap-y-2 max-sm:has-data-[slot=card-action]:grid-cols-1">
        <CardTitle><h2 className="font-bold">Desempenho das calibrações</h2></CardTitle>
        <CardDescription>Execuções e aprovações nos últimos 6 meses</CardDescription>
        <CardAction className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground max-sm:col-start-1 max-sm:row-span-1 max-sm:row-start-3 max-sm:justify-self-start">
          <span className="flex items-center gap-1.5"><i className="size-2 rounded-xs bg-primary" aria-hidden="true" />Realizadas</span>
          <span className="flex items-center gap-1.5"><i className="size-2 rounded-xs bg-success" aria-hidden="true" />Aprovadas</span>
        </CardAction>
      </CardHeader>
      <CardContent>
        <ChartContainer config={performanceConfig} className="aspect-auto h-56 w-full lg:h-64">
          <BarChart data={monthly} margin={{ top: 12, right: 8, left: -17, bottom: 2 }} barGap={6}>
            <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="3 3" />
            <XAxis dataKey="month" axisLine={false} tickLine={false} tick={{ fontSize: 12 }} dy={8} />
            <YAxis allowDecimals={false} axisLine={false} tickLine={false} tick={{ fontSize: 11 }} />
            <ChartTooltip cursor={{ fill: "var(--muted)" }} content={<ChartTooltipContent />} />
            <Bar isAnimationActive={false} dataKey="total" name="Realizadas" fill="var(--color-total)" radius={[5, 5, 0, 0]} maxBarSize={26} />
            <Bar isAnimationActive={false} dataKey="approved" name="Aprovadas" fill="var(--color-approved)" radius={[5, 5, 0, 0]} maxBarSize={26} />
          </BarChart>
        </ChartContainer>
      </CardContent>
      <CardFooter className="mt-auto flex-wrap justify-between gap-2 text-sm text-muted-foreground">
        <span><strong className="text-foreground">{calibrationCount}</strong> calibrações registradas</span>
        <Button variant="link" size="sm" className="px-0" render={<Link href="/relatorios" />}>
          Ver relatório <ArrowUpRight aria-hidden="true" />
        </Button>
      </CardFooter>
    </Card>
  );
}

export function ComplianceCard({
  counts,
  coverage,
  instrumentCount,
}: {
  counts: Counts;
  coverage: number;
  instrumentCount: number;
}) {
  const segments = [
    { key: "good", value: counts.good, dot: "bg-success" },
    { key: "soon", value: counts.soon, dot: "bg-warning" },
    { key: "overdue", value: counts.overdue, dot: "bg-danger" },
    { key: "empty", value: counts.empty, dot: "bg-muted-foreground" },
  ] as const;
  const chartData = instrumentCount ? segments.map(({ key, value }) => ({ key, value })) : [{ key: "noInstruments", value: 1 }];

  return (
    <Card className="min-w-0">
      <CardHeader>
        <CardTitle><h2 className="font-bold">Atendimento ao plano</h2></CardTitle>
        <CardDescription>Distribuição atual dos instrumentos</CardDescription>
        <CardAction>
          <Button variant="ghost" size="icon-sm" aria-label="Ver planejamento" title="Ver planejamento" render={<Link href="/planejamento" />}>
            <MoreHorizontal aria-hidden="true" />
          </Button>
        </CardAction>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="relative">
          <ChartContainer config={coverageConfig} className="aspect-auto h-[163px] w-full">
            <PieChart>
              <Pie isAnimationActive={false} data={chartData} innerRadius={61} outerRadius={73}
                paddingAngle={instrumentCount ? 3 : 0} dataKey="value" startAngle={90} endAngle={-270} stroke="none">
                {chartData.map(({ key }) => <Cell key={key} fill={`var(--color-${key})`} />)}
              </Pie>
            </PieChart>
          </ChartContainer>
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
            <strong data-dashboard-coverage className="font-mono text-3xl font-semibold tabular-nums">{coverage}%</strong>
            <span className="text-[13px] text-muted-foreground">do plano atendido</span>
          </div>
        </div>
        <ul className="grid grid-cols-2 gap-x-3 gap-y-2.5 text-[13px] text-muted-foreground">
          {segments.map(({ key, value, dot }) => (
            <li className="flex items-center gap-2" key={key}>
              <i className={`size-2 shrink-0 rounded-full ${dot}`} aria-hidden="true" />
              {coverageConfig[key].label}
              <strong className="ml-auto font-mono text-foreground">{String(value).padStart(2, "0")}</strong>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}
