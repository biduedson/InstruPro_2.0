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

const weekdays = ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"];
const monthLabel = new Intl.DateTimeFormat("pt-BR", { month: "long", year: "numeric", timeZone: "UTC" });
const dayLabel = new Intl.DateTimeFormat("pt-BR", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
const statusTone = {
  "Em dia": "dashboard-status-success",
  "Próximo do vencimento": "dashboard-status-warning",
  Vencido: "dashboard-status-danger",
  "Sem calibração": "dashboard-status-neutral",
  Reprovado: "dashboard-status-danger",
};

export function PlanningCalendarView({ calendar, month, today, previousHref, nextHref, todayHref, listHref }: Props) {
  return (
    <section aria-labelledby="planning-month" className="dashboard-panel space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id="planning-month" className="text-lg font-semibold first-letter:uppercase">
            {monthLabel.format(new Date(month + "-01T12:00:00Z"))}
          </h2>
          <p className="text-sm text-muted-foreground">{calendar.scheduled.length} vencimento(s) no mês.</p>
        </div>
        <nav aria-label="Navegação entre meses" className="flex flex-wrap gap-2">
          {previousHref && <Button variant="outline" size="icon" render={<Link href={previousHref} aria-label="Mês anterior" />}>
            <ChevronLeft aria-hidden="true" />
          </Button>}
          <Button variant="outline" render={<Link href={todayHref} />}><CalendarDays aria-hidden="true" /> Mês atual</Button>
          {nextHref && <Button variant="outline" size="icon" render={<Link href={nextHref} aria-label="Próximo mês" />}>
            <ChevronRight aria-hidden="true" />
          </Button>}
        </nav>
      </div>
      {calendar.withoutDate > 0 && <p className="text-sm text-muted-foreground">
        {calendar.withoutDate} instrumento(s) sem data prevista. <Link href={listHref} className="underline">Consultar na lista</Link>
      </p>}
      {!calendar.scheduled.length && <p className="text-sm">Nenhum vencimento para este mês e filtros.</p>}
      <div className="hidden grid-cols-7 gap-px text-center text-xs font-medium text-muted-foreground lg:grid" aria-hidden="true">
        {weekdays.map((day) => <span className="py-1" key={day}>{day}</span>)}
      </div>
      <ol className="grid list-none gap-2 lg:grid-cols-7 lg:gap-px lg:overflow-hidden lg:rounded-lg lg:border lg:bg-border">
        {calendar.days.map((day, index) => day ? (
          <li key={day.date} className={(day.instruments.length ? "block" : "hidden lg:block") +
            " min-w-0 rounded-md border bg-background p-2 lg:min-h-24 lg:rounded-none lg:border-0" +
            (day.date === today ? " ring-2 ring-inset ring-primary" : "")}>
            <time dateTime={day.date} aria-current={day.date === today ? "date" : undefined} className="text-sm font-semibold">
              <span className="lg:sr-only">{dayLabel.format(new Date(day.date + "T12:00:00Z"))}</span>
              <span className="hidden lg:inline" aria-hidden="true">{Number(day.date.slice(-2))}</span>
            </time>
            {day.instruments.length > 0 && <ul className="mt-2 space-y-1">
              {day.instruments.map((item) => {
                const status = getCalibrationStatus(item, today);
                return <li key={item.id}>
                  <Link href={"/instrumentos/" + item.id} className="block rounded-md border px-2 py-1.5 text-xs hover:bg-muted focus-visible:outline focus-visible:outline-ring"
                    title={item.description + " · " + formatDateLabel(day.date)}>
                    <span className="block font-semibold break-words">{item.tag}</span>
                    <span className="block break-words text-muted-foreground">{item.area || "Área não informada"}</span>
                    {item.criticality && <span className="block text-muted-foreground">{item.criticality} criticidade</span>}
                    <span className={"dashboard-status mt-1 whitespace-normal " + statusTone[status]}>{status}</span>
                  </Link>
                </li>;
              })}
            </ul>}
          </li>
        ) : <li key={"empty-" + index} className="hidden bg-muted/40 lg:block" aria-hidden="true" />)}
      </ol>
    </section>
  );
}
