"use client";

import Link from "next/link";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { ArrowUpRight, MoreHorizontal } from "lucide-react";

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

const chartColors = {
  primary: "var(--primary)",
  success: "var(--success)",
  warning: "var(--warning)",
  danger: "var(--danger)",
  border: "var(--border)",
  muted: "var(--muted)",
  mutedForeground: "var(--overview-ink-muted, var(--muted-foreground))",
};

export function CalibrationPerformanceChart({
  monthly,
  calibrationCount,
}: {
  monthly: MonthlyCalibration[];
  calibrationCount: number;
}) {
  return (
    <section className="dashboard-panel">
      <div className="dashboard-panel-head">
        <div>
          <h2>Desempenho das calibrações</h2>
          <p>Execuções e aprovações nos últimos 6 meses</p>
        </div>
        <div className="dashboard-chart-legend">
          <span>
            <i className="dashboard-legend-dot" />
            Realizadas
          </span>
          <span>
            <i className="dashboard-legend-dot success" />
            Aprovadas
          </span>
        </div>
      </div>
      <div className="dashboard-chart-wrap">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={monthly} margin={{ top: 12, right: 8, left: -17, bottom: 2 }} barGap={6}>
            <CartesianGrid vertical={false} stroke={chartColors.border} strokeDasharray="3 3" />
            <XAxis
              dataKey="month"
              axisLine={false}
              tickLine={false}
              tick={{ fill: chartColors.mutedForeground, fontSize: 12 }}
              dy={8}
            />
            <YAxis
              allowDecimals={false}
              axisLine={false}
              tickLine={false}
              tick={{ fill: chartColors.mutedForeground, fontSize: 11 }}
            />
            <Tooltip
              cursor={{ fill: chartColors.muted }}
              contentStyle={{ backgroundColor: "var(--popover)", borderColor: chartColors.border, borderRadius: 10 }}
              labelStyle={{ color: "var(--popover-foreground)", fontWeight: 700 }}
              itemStyle={{ color: "var(--popover-foreground)" }}
            />
            <Bar
              isAnimationActive={false}
              dataKey="total"
              name="Realizadas"
              fill={chartColors.primary}
              radius={[5, 5, 0, 0]}
              maxBarSize={26}
            />
            <Bar
              isAnimationActive={false}
              dataKey="approved"
              name="Aprovadas"
              fill={chartColors.success}
              radius={[5, 5, 0, 0]}
              maxBarSize={26}
            />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <div className="dashboard-chart-footer">
        <span>
          <strong>{calibrationCount}</strong> calibrações registradas
        </span>
        <Link href="/relatorios" className="dashboard-inline-link">
          Ver relatório <ArrowUpRight size={11} aria-hidden="true" />
        </Link>
      </div>
    </section>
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
    { name: "Em dia", value: counts.good, color: chartColors.success },
    { name: "A vencer", value: counts.soon, color: chartColors.warning },
    { name: "Vencidos", value: counts.overdue, color: chartColors.danger },
    { name: "Sem registro", value: counts.empty, color: chartColors.border },
  ];
  const chartData = instrumentCount
    ? segments
    : [{ name: "Sem instrumentos", value: 1, color: chartColors.border }];

  return (
    <section className="dashboard-panel dashboard-panel-compact">
      <div className="dashboard-panel-head">
        <div>
          <h2>Atendimento ao plano</h2>
          <p>Distribuição atual dos instrumentos</p>
        </div>
        <Link
          href="/planejamento"
          aria-label="Ver planejamento"
          title="Ver planejamento"
          className="dashboard-icon-link"
        >
          <MoreHorizontal size={16} aria-hidden="true" />
        </Link>
      </div>
      <div className="dashboard-ring">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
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
              {chartData.map((segment) => (
                <Cell key={segment.name} fill={segment.color} />
              ))}
            </Pie>
          </PieChart>
        </ResponsiveContainer>
        <div className="dashboard-ring-label">
          <strong>{coverage}%</strong>
          <span>do plano atendido</span>
        </div>
      </div>
      <div className="dashboard-compliance-list">
        {[
          { label: "Em dia", value: counts.good, tone: "success" },
          { label: "A vencer", value: counts.soon, tone: "warning" },
          { label: "Vencidos", value: counts.overdue, tone: "danger" },
          { label: "Sem registro", value: counts.empty, tone: "neutral" },
        ].map((item) => (
          <div className="dashboard-compliance-item" key={item.label}>
            <i className={`dashboard-dot ${item.tone}`} />
            {item.label}
            <strong>{String(item.value).padStart(2, "0")}</strong>
          </div>
        ))}
      </div>
    </section>
  );
}
