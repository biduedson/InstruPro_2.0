"use client";

import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { Calendar } from "@/components/ui/calendar";

type Props = {
  month: string;
  today: string;
  counts: Record<string, number>;
};

const dateKey = (date: Date) => format(date, "yyyy-MM-dd");
const calendarDate = (date: string) => new Date(date + "T12:00:00");

export function PlanningMonthPicker({ month, today, counts }: Props) {
  return (
    <Calendar
      aria-label="Calendário de vencimentos"
      className="w-full max-w-sm self-start rounded-xl border"
      month={calendarDate(month + "-01")}
      today={calendarDate(today)}
      locale={ptBR}
      weekStartsOn={1}
      hideNavigation
      disableNavigation
      showOutsideDays={false}
      mode="single"
      modifiers={{ scheduled: Object.keys(counts).map(calendarDate) }}
      modifiersClassNames={{
        scheduled:
          "[&_button]:font-semibold [&_button]:underline [&_button]:decoration-primary [&_button]:underline-offset-4",
      }}
      labels={{
        labelDayButton: (date, modifiers) => {
          const count = counts[dateKey(date)];
          return [
            format(date, "PPPP", { locale: ptBR }),
            modifiers.today && "Hoje",
            modifiers.selected && "Selecionado",
            count === 1
              ? "1 vencimento"
              : count
                ? count + " vencimentos"
                : "Sem vencimentos",
          ]
            .filter(Boolean)
            .join(", ");
        },
      }}
      onDayClick={(date) => {
        const target = document.getElementById("planning-day-" + dateKey(date));
        target?.scrollIntoView({ block: "nearest" });
        target?.focus({ preventScroll: true });
      }}
    />
  );
}
