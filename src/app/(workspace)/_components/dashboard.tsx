import Link from "next/link";
import { workspaceHref } from "@/lib/workspace-modules";
import { CalendarDays, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardTitle } from "@/components/ui/card";
import {
  getCalibrationStatus,
  type CalibrationStatus,
  type Instrument,
} from "@/types/calibration";
import type { DashboardData } from "../_lib/dashboard-data";
import { AttentionAlerts, UpcomingCalibrations } from "./dashboard-lists";
import { CalibrationPerformanceChart, ComplianceCard } from "./dashboard-charts";
import { DashboardStats } from "./dashboard-stats";
import styles from "./dashboard.module.css";

type StatusCounts = {
  good: number;
  soon: number;
  overdue: number;
  empty: number;
};

function getStatusCounts(instruments: Instrument[], today: string): StatusCounts {
  const counts: StatusCounts = { good: 0, soon: 0, overdue: 0, empty: 0 };

  for (const instrument of instruments) {
    const status = getCalibrationStatus(instrument, today);

    if (status === "Em dia") counts.good += 1;
    if (status === "Próximo do vencimento") counts.soon += 1;
    if (status === "Vencido" || status === "Reprovado") counts.overdue += 1;
    if (status === "Sem calibração") counts.empty += 1;
  }

  return counts;
}

function getMonthlyCalibrations({ calibrations, today }: DashboardData) {
  const currentDate = new Date(`${today}T12:00:00Z`);

  return Array.from({ length: 6 }, (_, index) => {
    const monthDate = new Date(
      Date.UTC(currentDate.getUTCFullYear(), currentDate.getUTCMonth() - 5 + index, 1),
    );
    const monthKey = monthDate.toISOString().slice(0, 7);

    return {
      month: new Intl.DateTimeFormat("pt-BR", {
        month: "short",
        timeZone: "UTC",
      })
        .format(monthDate)
        .replace(".", ""),
      total: calibrations.filter((item) => item.execution_date.startsWith(monthKey)).length,
      approved: calibrations.filter(
        (item) =>
          item.execution_date.startsWith(monthKey) && item.result === "Aprovado",
      ).length,
    };
  });
}

function getMonthLabel(today: string): string {
  return new Intl.DateTimeFormat("pt-BR", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${today}T12:00:00Z`));
}

function isAttentionStatus(status: CalibrationStatus): boolean {
  return status === "Vencido" || status === "Próximo do vencimento" || status === "Reprovado";
}

type Props = { data: DashboardData; scope: string | null; canViewReports: boolean };

export function Dashboard({ data, scope, canViewReports }: Props) {
  const { instruments, calibrationCount, today } = data;
  const counts = getStatusCounts(instruments, today);
  const coverage = instruments.length
    ? Math.round(((counts.good + counts.soon) / instruments.length) * 100)
    : 0;
  const upcoming = [...instruments]
    .filter((instrument) => instrument.next_calibration)
    .sort((left, right) =>
      (left.next_calibration ?? "").localeCompare(right.next_calibration ?? ""),
    )
    .slice(0, 5);
  const alerts = [...instruments]
    .filter((instrument) => isAttentionStatus(getCalibrationStatus(instrument, today)))
    .sort((left, right) =>
      (left.next_calibration ?? "9999").localeCompare(right.next_calibration ?? "9999"),
    )
    .slice(0, 3);
  const alertCount = counts.overdue + counts.soon;

  return (
    <div className="grid min-w-0 gap-5 lg:gap-6">
      <Card className={`${styles.hero} rounded-2xl py-0 text-slate-50 ring-0`}>
        <CardContent className="flex flex-col gap-4 p-5 md:flex-row md:items-center md:justify-between lg:p-8">
          <div className="min-w-0">
            <p className="mb-2 text-xs font-bold tracking-widest text-sky-200">CALIBSYS</p>
            <CardTitle className="text-inherit">
              <h1 className="text-3xl leading-tight font-extrabold tracking-tight lg:text-[2.75rem]">Visão geral</h1>
            </CardTitle>
            <CardDescription className="mt-1.5 leading-relaxed text-slate-200">
              Precisão em cada instrumento. Controle em cada calibração.
            </CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 md:justify-end">
            <Badge variant="outline" className="h-11 gap-2 rounded-[10px] border-white/20 bg-white/5 px-3 text-[13px] text-slate-50">
              <CalendarDays aria-hidden="true" />
              {getMonthLabel(today)}
            </Badge>
            <Button size="lg" className={styles.primaryAction} render={<Link href={workspaceHref("/calibracoes", scope)} />}>
              <Plus aria-hidden="true" />
              Nova calibração
            </Button>
          </div>
        </CardContent>
      </Card>

      <DashboardStats instrumentCount={instruments.length} counts={counts} />
      <div className="grid min-w-0 gap-5 xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)] xl:gap-6">
        <CalibrationPerformanceChart
          monthly={getMonthlyCalibrations(data)}
          calibrationCount={calibrationCount}
          reportHref={canViewReports ? workspaceHref("/relatorios", scope) : undefined}
        />
        <ComplianceCard
          counts={counts}
          coverage={coverage}
          scope={scope}
          instrumentCount={instruments.length}
        />
      </div>
      <div className="grid min-w-0 gap-5 xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)] xl:gap-6">
        <UpcomingCalibrations scope={scope} instruments={upcoming} today={today} />
        <AttentionAlerts scope={scope} instruments={alerts} today={today} alertCount={alertCount} />
      </div>
    </div>
  );
}
