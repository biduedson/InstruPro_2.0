import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { PlanningMonthPicker } from "./planning-month-picker";
import Link from "next/link";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatDateLabel, getCalibrationStatus } from "@/types/calibration";
import type { PlanningCalendar } from "../_lib/planning-calendar";

type Props = {
  calendar: PlanningCalendar;
  month: string;
  today: string;
  previousHref: string | null;
  nextHref: string | null;
  todayHref: string;
  listHref: string;
};

const monthLabel = new Intl.DateTimeFormat("pt-BR", {
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});
const dayLabel = new Intl.DateTimeFormat("pt-BR", {
  weekday: "long",
  day: "numeric",
  month: "long",
  timeZone: "UTC",
});
const statusTone = {
  "Em dia": "border-success/30 bg-success-soft text-success",
  "Próximo do vencimento": "border-warning/30 bg-warning-soft text-warning",
  Vencido: "border-danger/30 bg-danger-soft text-danger",
  "Sem calibração": "",
  Reprovado: "border-danger/30 bg-danger-soft text-danger",
};

export function PlanningCalendarView({
  calendar,
  month,
  today,
  previousHref,
  nextHref,
  todayHref,
  listHref,
}: Props) {
  const scheduledDays = calendar.days.flatMap((day) =>
    day && day.instruments.length > 0 ? [day] : [],
  );
  const counts = Object.fromEntries(
    scheduledDays.map((day) => [day.date, day.instruments.length]),
  );

  return (
    <Card role="region" aria-labelledby="planning-month" className="min-w-0">
      <CardHeader className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <CardTitle>
            <h2 id="planning-month" className="first-letter:uppercase">
              {monthLabel.format(new Date(month + "-01T12:00:00Z"))}
            </h2>
          </CardTitle>
          <CardDescription>
            {calendar.scheduled.length} vencimento(s) no mês.
          </CardDescription>
        </div>
        <nav
          aria-label="Navegação entre meses"
          className="flex flex-wrap gap-2"
        >
          {previousHref && (
            <Button
              variant="outline"
              size="icon"
              render={<Link href={previousHref} aria-label="Mês anterior" />}
            >
              <ChevronLeft aria-hidden="true" />
            </Button>
          )}
          <Button variant="outline" render={<Link href={todayHref} />}>
            <CalendarDays aria-hidden="true" /> Mês atual
          </Button>
          {nextHref && (
            <Button
              variant="outline"
              size="icon"
              render={<Link href={nextHref} aria-label="Próximo mês" />}
            >
              <ChevronRight aria-hidden="true" />
            </Button>
          )}
        </nav>
      </CardHeader>
      <CardContent className="space-y-4">
        {calendar.withoutDate > 0 && (
          <p className="text-sm text-muted-foreground">
            {calendar.withoutDate} instrumento(s) sem data prevista.{" "}
            <Link href={listHref} className="underline">
              Consultar na lista
            </Link>
          </p>
        )}
        <div className="grid min-w-0 gap-4 xl:grid-cols-[minmax(0,20rem)_minmax(0,1fr)]">
          <PlanningMonthPicker month={month} today={today} counts={counts} />
          {scheduledDays.length ? (
            <ol
              className="grid min-w-0 gap-3"
              aria-label="Agenda de vencimentos"
            >
              {scheduledDays.map((day) => (
                <li key={day.date}>
                  <Card size="sm">
                    <CardHeader>
                      <CardTitle>
                        <h3
                          id={"planning-day-" + day.date}
                          tabIndex={-1}
                          className="scroll-mt-24 rounded-sm first-letter:uppercase focus:outline-2 focus:outline-ring"
                        >
                          <time
                            dateTime={day.date}
                            aria-current={
                              day.date === today ? "date" : undefined
                            }
                          >
                            {dayLabel.format(new Date(day.date + "T12:00:00Z"))}
                          </time>
                        </h3>
                      </CardTitle>
                    </CardHeader>
                    <CardContent>
                      <ul className="grid gap-2 sm:grid-cols-2">
                        {day.instruments.map((item) => {
                          const status = getCalibrationStatus(item, today);
                          return (
                            <li key={item.id} className="min-w-0">
                              <Button
                                variant="outline"
                                className="h-auto min-h-10 w-full flex-col items-start gap-1 px-3 py-2 text-left whitespace-normal"
                                render={
                                  <Link
                                    href={"/instrumentos/" + item.id}
                                    title={
                                      item.description +
                                      " · " +
                                      formatDateLabel(day.date)
                                    }
                                  />
                                }
                              >
                                <span className="wrap-anywhere font-semibold">
                                  {item.tag}
                                </span>
                                <span className="wrap-anywhere text-xs font-normal text-muted-foreground">
                                  {item.area || "Área não informada"}
                                </span>
                                {item.criticality && (
                                  <span className="text-xs font-normal text-muted-foreground">
                                    {item.criticality} criticidade
                                  </span>
                                )}
                                <Badge
                                  variant="outline"
                                  className={
                                    "h-auto max-w-full whitespace-normal " +
                                    statusTone[status]
                                  }
                                >
                                  {status}
                                </Badge>
                              </Button>
                            </li>
                          );
                        })}
                      </ul>
                    </CardContent>
                  </Card>
                </li>
              ))}
            </ol>
          ) : (
            <Empty>
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <CalendarDays aria-hidden="true" />
                </EmptyMedia>
                <EmptyTitle>Nenhum vencimento</EmptyTitle>
                <EmptyDescription>
                  Nenhum vencimento para este mês e filtros.
                </EmptyDescription>
              </EmptyHeader>
            </Empty>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
