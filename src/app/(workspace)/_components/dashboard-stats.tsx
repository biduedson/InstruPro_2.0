import {
  ArrowUpRight,
  CheckCheck,
  Clock3,
  Gauge,
  TriangleAlert,
} from "lucide-react";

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
    <section aria-label="Indicadores de calibração" className="dashboard-stats">
      {cards.map((card) => {
        const Icon = card.icon;

        return (
          <article className="dashboard-stat-card" key={card.label}>
            <div className="dashboard-stat-top">
              <span className="dashboard-stat-label">{card.label}</span>
              <span className={`dashboard-stat-icon ${card.tone}`}>
                <Icon size={17} aria-hidden="true" />
              </span>
            </div>
            <p className="dashboard-stat-value">{String(card.value).padStart(2, "0")}</p>
            <p className="dashboard-stat-foot">
              <span className={`dashboard-stat-foot-icon ${card.tone}`}>
                {card.tone === "success" ? (
                  <ArrowUpRight size={12} aria-hidden="true" />
                ) : (
                  <Icon size={12} aria-hidden="true" />
                )}
              </span>
              {card.foot}
            </p>
          </article>
        );
      })}
    </section>
  );
}
