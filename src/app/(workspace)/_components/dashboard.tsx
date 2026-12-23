import Link from "next/link";
import { workspaceHref } from "@/lib/workspace-modules";
import { ChevronDown, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import {
  getCalibrationStatus,
  type CalibrationStatus,
  type Instrument,
} from "@/types/calibration";
import type { DashboardData } from "../_lib/dashboard-data";
import { AttentionAlerts, UpcomingCalibrations } from "./dashboard-lists";
import {
  CalibrationPerformanceChart,
  ComplianceCard,
} from "./dashboard-charts";
import { DashboardStats } from "./dashboard-stats";
import styles from "./dashboard.module.css";

type StatusCounts = {
  good: number;
  soon: number;
  overdue: number;
  empty: number;
};

function getStatusCounts(
  instruments: Instrument[],
  today: string,
): StatusCounts {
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
      Date.UTC(
        currentDate.getUTCFullYear(),
        currentDate.getUTCMonth() - 5 + index,
        1,
      ),
    );
    const monthKey = monthDate.toISOString().slice(0, 7);

    return {
      month: new Intl.DateTimeFormat("pt-BR", {
        month: "short",
        timeZone: "UTC",
      })
        .format(monthDate)
        .replace(".", ""),
      total: calibrations.filter((item) =>
        item.execution_date.startsWith(monthKey),
      ).length,
      approved: calibrations.filter(
        (item) =>
          item.execution_date.startsWith(monthKey) &&
          item.result === "Aprovado",
      ).length,
    };
  });
}

function isAttentionStatus(status: CalibrationStatus): boolean {
  return (
    status === "Vencido" ||
    status === "Próximo do vencimento" ||
    status === "Reprovado"
  );
}

type Props = {
  data: DashboardData;
  scope: string | null;
  canViewReports: boolean;
};

export function Dashboard({ data, scope, canViewReports }: Props) {
  const { instruments, calibrationCount, today } = data;
  const counts = getStatusCounts(instruments, today);
  const coverage = instruments.length
    ? Math.round(((counts.good + counts.soon) / instruments.length) * 100)
    : 0;
  const endOfWindow = new Date(`${today}T12:00:00Z`);
  endOfWindow.setUTCDate(endOfWindow.getUTCDate() + 6);
  const lastDay = endOfWindow.toISOString().slice(0, 10);
  const upcoming = instruments
    .filter(
      ({ next_calibration }) =>
        next_calibration &&
        next_calibration >= today &&
        next_calibration <= lastDay,
    )
    .sort((left, right) =>
      (left.next_calibration ?? "").localeCompare(right.next_calibration ?? ""),
    );
  const alerts = instruments
    .filter((instrument) =>
      isAttentionStatus(getCalibrationStatus(instrument, today)),
    )
    .sort((left, right) =>
      (left.next_calibration ?? "9999").localeCompare(
        right.next_calibration ?? "9999",
      ),
    )
    .slice(0, 4);
  const alertCount = counts.overdue + counts.soon;

  return (
    <div className="grid min-w-0 gap-4">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-3xl leading-tight font-extrabold tracking-tight lg:text-[2.5rem]">
            Visão geral
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Acompanhe os prazos e organize as próximas calibrações.
          </p>
        </div>
        <Button
          className="self-start sm:self-auto"
          render={<Link href={workspaceHref("/calibracoes", scope)} />}
        >
          <Plus aria-hidden="true" /> Nova calibração
        </Button>
      </header>

      <DashboardStats instrumentCount={instruments.length} counts={counts} />
      <div className={styles.overviewGrid}>
        <AttentionAlerts
          scope={scope}
          instruments={alerts}
          today={today}
          alertCount={alertCount}
        />
        <UpcomingCalibrations scope={scope} instruments={upcoming} />
      </div>
      <CalibrationPerformanceChart
        monthly={getMonthlyCalibrations(data)}
        calibrationCount={calibrationCount}
        reportHref={
          canViewReports ? workspaceHref("/relatorios", scope) : undefined
        }
      />
      <Collapsible className="min-w-0">
        <CollapsibleTrigger
          render={
            <Button
              type="button"
              variant="ghost"
              className="group text-primary"
            />
          }
        >
          <ChevronDown
            aria-hidden="true"
            className="motion-safe:transition-transform group-aria-expanded:rotate-180"
          />
          Ver atendimento ao plano
        </CollapsibleTrigger>
        <CollapsibleContent className="pt-2">
          <ComplianceCard
            counts={counts}
            coverage={coverage}
            scope={scope}
            instrumentCount={instruments.length}
          />
        </CollapsibleContent>
      </Collapsible>
    </div>
  );
}
