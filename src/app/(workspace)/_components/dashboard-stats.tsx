import {
  ArrowUpRight,
  CheckCheck,
  Clock3,
  Gauge,
  TriangleAlert,
} from "lucide-react";

import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

const tones = {
  default: "bg-accent text-primary",
  success: "bg-success-soft text-success",
  warning: "bg-warning-soft text-warning",
  danger: "bg-danger-soft text-danger",
};

type DashboardCounts = {
  good: number;
  soon: number;
  overdue: number;
  empty: number;
};

type Props = {
  instrumentCount: number;
  counts: DashboardCounts;
};

export function DashboardStats({ instrumentCount, counts }: Props) {
  const cards = [
    {
      label: "Total de instrumentos",
      value: instrumentCount,
      icon: Gauge,
      tone: "default",
      foot: "Instrumentos no seu inventário",
    },
    {
      label: "Calibrações em dia",
      value: counts.good,
      icon: CheckCheck,
      tone: "success",
      foot: `${instrumentCount ? Math.round((counts.good / instrumentCount) * 100) : 0}% do inventário`,
    },
    {
      label: "Próximos do vencimento",
      value: counts.soon,
      icon: Clock3,
      tone: "warning",
      foot: "Vencimento nos próximos 30 dias",
    },
    {
      label: "Calibrações vencidas",
      value: counts.overdue,
      icon: TriangleAlert,
      tone: "danger",
      foot: "Instrumentos que exigem atenção",
    },
  ] as const;

  return (
    <section aria-label="Indicadores de calibração" className="grid grid-cols-2 gap-3 md:gap-4 xl:grid-cols-4">
      {cards.map((card) => {
        const Icon = card.icon;

        return (
          <Card key={card.label} className="min-w-0 gap-2 [--card-spacing:--spacing(3.5)] md:[--card-spacing:--spacing(5)]">
            <CardHeader className="max-sm:has-data-[slot=card-action]:grid-cols-1">
              <CardTitle className="font-semibold max-sm:col-start-1 max-sm:row-start-2 max-sm:min-h-10 max-sm:text-sm">{card.label}</CardTitle>
              <CardAction className={`grid size-9 place-items-center rounded-lg max-sm:col-start-1 max-sm:row-span-1 max-sm:justify-self-start ${tones[card.tone]}`}>
                <Icon size={18} aria-hidden="true" />
              </CardAction>
            </CardHeader>
            <CardContent className="space-y-1.5">
              <p data-dashboard-metric className="font-mono text-3xl font-semibold text-card-foreground tabular-nums lg:text-4xl">
                {String(card.value).padStart(2, "0")}
              </p>
              <CardDescription className="flex items-start gap-1.5 text-[13px] leading-snug">
                {card.tone === "success" ? (
                  <ArrowUpRight className="mt-0.5 size-3 shrink-0 text-success" aria-hidden="true" />
                ) : (
                  <Icon className="mt-0.5 size-3 shrink-0" aria-hidden="true" />
                )}
                {card.foot}
              </CardDescription>
            </CardContent>
          </Card>
        );
      })}
    </section>
  );
}
