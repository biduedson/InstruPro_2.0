import { CheckCheck, Clock3, Gauge, TriangleAlert } from "lucide-react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

type Props = {
  instrumentCount: number;
  counts: { good: number; soon: number; overdue: number };
};

export function DashboardStats({ instrumentCount, counts }: Props) {
  const cards = [
    {
      label: "Instrumentos",
      value: instrumentCount,
      icon: Gauge,
      tone: "bg-accent text-primary",
      foot: "Inventário atual",
    },
    {
      label: "Em dia",
      value: counts.good,
      icon: CheckCheck,
      tone: "bg-success-soft text-success",
      foot: "Calibrações no prazo",
    },
    {
      label: "A vencer",
      value: counts.soon,
      icon: Clock3,
      tone: "bg-warning-soft text-warning",
      foot: "Nos próximos 30 dias",
    },
    {
      label: "Vencidos e reprovados",
      value: counts.overdue,
      icon: TriangleAlert,
      tone: "bg-danger-soft text-danger",
      foot: "Requerem atenção",
    },
  ];

  return (
    <section
      aria-label="Indicadores de calibração"
      className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-4"
    >
      {cards.map(({ label, icon: Icon, tone, value, foot }) => (
        <Card
          key={label}
          className="min-w-0 gap-1 py-3 [--card-spacing:--spacing(3)] sm:[--card-spacing:--spacing(4)]"
        >
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-xs font-semibold sm:text-sm">
              <span
                className={`grid size-7 shrink-0 place-items-center rounded-md ${tone}`}
              >
                <Icon size={15} aria-hidden="true" />
              </span>
              {label}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-1">
            <p
              data-dashboard-metric
              className="text-2xl leading-tight font-extrabold tracking-tight tabular-nums sm:text-3xl"
            >
              {value}
            </p>
            <CardDescription className="text-xs leading-snug">
              {foot}
            </CardDescription>
          </CardContent>
        </Card>
      ))}
    </section>
  );
}
