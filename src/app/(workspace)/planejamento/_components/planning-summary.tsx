import { CalendarDays, Clock3, TriangleAlert } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { PlanningDeadlines } from "../_lib/planning-calendar";

type Props = { deadlines: PlanningDeadlines };

export function PlanningSummary({ deadlines }: Props) {
  const indicators = [
    {
      key: "overdue",
      label: "Vencidos",
      icon: TriangleAlert,
      tone: "bg-danger-soft text-danger",
    },
    {
      key: "dueInThirtyDays",
      label: "A vencer em 30 dias",
      icon: Clock3,
      tone: "bg-warning-soft text-warning",
    },
    {
      key: "dueInSevenDays",
      label: "Itens nos próximos 7 dias",
      icon: CalendarDays,
      tone: "bg-accent text-primary",
    },
  ] as const;

  return (
    <section
      aria-label="Vencimentos no inventário selecionado"
      className="grid grid-cols-1 gap-3 sm:grid-cols-3"
    >
      {indicators.map(({ key, label, icon: Icon, tone }) => (
        <Card key={key} size="sm" className="min-w-0 gap-2">
          <CardHeader>
            <CardTitle className="flex min-h-7 items-center gap-2 text-sm">
              <span
                className={`grid size-7 shrink-0 place-items-center rounded-md ${tone}`}
              >
                <Icon className="size-4" aria-hidden="true" />
              </span>
              {label}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl leading-tight font-extrabold tabular-nums">
              {deadlines[key]}
            </p>
          </CardContent>
        </Card>
      ))}
    </section>
  );
}
