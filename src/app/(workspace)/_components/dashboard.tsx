import Link from "next/link";
import { CalendarDays, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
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

export function Dashboard({ data }: { data: DashboardData }) {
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
    <div className={`dashboard-page ${styles.pilot}`}>
      <div className={`dashboard-page-heading ${styles.hero}`}>
        <div>
          <p className="dashboard-eyebrow">CALIBSYS</p>
          <h1>Visão geral</h1>
          <p className="dashboard-subtitle">
            Precisão em cada instrumento. Controle em cada calibração.
          </p>
        </div>
        <div className="dashboard-heading-actions">
          <span className="dashboard-period-pill">
            <CalendarDays size={14} aria-hidden="true" />
            {getMonthLabel(today)}
          </span>
          <Button size="lg" className={styles.primaryAction} render={<Link href="/calibracoes" />}>
            <Plus aria-hidden="true" />
            Nova calibração
          </Button>
        </div>
      </div>

      <DashboardStats instrumentCount={instruments.length} counts={counts} />
      <div className="dashboard-middle">
        <CalibrationPerformanceChart
          monthly={getMonthlyCalibrations(data)}
          calibrationCount={calibrationCount}
        />
        <ComplianceCard
          counts={counts}
          coverage={coverage}
          instrumentCount={instruments.length}
        />
      </div>
      <div className="dashboard-bottom-grid">
        <UpcomingCalibrations instruments={upcoming} today={today} />
        <AttentionAlerts instruments={alerts} today={today} alertCount={alertCount} />
      </div>
    </div>
  );
}
