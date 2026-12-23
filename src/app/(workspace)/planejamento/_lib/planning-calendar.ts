import { z } from "zod";
import { CALIBRATION_STATUSES, getCalibrationStatus, INSTRUMENT_CRITICALITIES, type Instrument } from "@/types/calibration";

const monthSchema = z.string().regex(/^(?!0000)[0-9]{4}-(0[1-9]|1[0-2])$/);
const allOption = z.string().trim().catch("").transform((value) => value === "Todas" ? "" : value);
const planningParamsSchema = z.object({
  q: z.string().trim().catch(""),
  variable: allOption,
  status: z.enum(CALIBRATION_STATUSES).or(z.literal("")).catch(""),
  area: allOption,
  criticality: z.enum(INSTRUMENT_CRITICALITIES).or(z.enum(["", "sem"])).catch(""),
  visao: z.enum(["calendario", "lista"]).catch("calendario"),
  mes: monthSchema.optional().catch(undefined),
});

export type PlanningParams = z.infer<typeof planningParamsSchema>;
export type PlanningDay = { date: string; instruments: Instrument[] };
export type PlanningCalendar = { days: (PlanningDay | null)[]; scheduled: Instrument[]; withoutDate: number };

export type PlanningDeadlines = {
  overdue: number;
  dueInThirtyDays: number;
  dueInSevenDays: number;
};

export function summarizePlanningDeadlines(instruments: Instrument[], today: string): PlanningDeadlines {
  const weekEnd = new Date(today + "T12:00:00Z");
  weekEnd.setUTCDate(weekEnd.getUTCDate() + 7);
  const counts: PlanningDeadlines = { overdue: 0, dueInThirtyDays: 0, dueInSevenDays: 0 };

  for (const instrument of instruments) {
    const status = getCalibrationStatus(instrument, today);
    if (status === "Vencido") counts.overdue += 1;
    if (status === "Próximo do vencimento") {
      counts.dueInThirtyDays += 1;
      if (instrument.next_calibration && Date.parse(instrument.next_calibration + "T12:00:00Z") <= weekEnd.getTime()) {
        counts.dueInSevenDays += 1;
      }
    }
  }

  return counts;
}

export function parsePlanningParams(input: Record<string, unknown>, today: string): PlanningParams & { mes: string } {
  const params = planningParamsSchema.parse(input);
  return { ...params, mes: params.mes ?? today.slice(0, 7) };
}

export function shiftPlanningMonth(month: string, offset: number): string | null {
  const cursor = new Date(month + "-01T12:00:00Z");
  cursor.setUTCMonth(cursor.getUTCMonth() + offset);
  return cursor.getUTCFullYear() >= 1 && cursor.getUTCFullYear() <= 9999 ? cursor.toISOString().slice(0, 7) : null;
}

export function filterPlanningInstruments(instruments: Instrument[], params: PlanningParams, today: string): Instrument[] {
  const query = params.q.toLocaleLowerCase("pt-BR");
  return instruments.filter((item) =>
    (!query || [item.tag, item.description, item.manufacturer, item.location, item.area]
      .some((value) => value.toLocaleLowerCase("pt-BR").includes(query))) &&
    (!params.variable || item.variable === params.variable) &&
    (!params.status || getCalibrationStatus(item, today) === params.status) &&
    (!params.area || item.area === params.area) &&
    (!params.criticality || (item.criticality ?? "sem") === params.criticality),
  ).sort((a, b) => (a.next_calibration ?? "9999-99-99").localeCompare(b.next_calibration ?? "9999-99-99")
    || a.tag.localeCompare(b.tag, "pt-BR"));
}

export function buildPlanningCalendar(instruments: Instrument[], month: string): PlanningCalendar {
  const cursor = new Date(month + "-01T12:00:00Z");
  const days: (PlanningDay | null)[] = Array.from({ length: (cursor.getUTCDay() + 6) % 7 }, () => null);
  const grouped = new Map<string, Instrument[]>();
  const scheduled: Instrument[] = [];
  let withoutDate = 0;
  for (const item of instruments) {
    if (!item.next_calibration) {
      withoutDate += 1;
      continue;
    }
    if (!item.next_calibration.startsWith(month + "-")) continue;
    scheduled.push(item);
    const onDate = grouped.get(item.next_calibration) ?? [];
    onDate.push(item);
    grouped.set(item.next_calibration, onDate);
  }
  const expectedMonth = cursor.getUTCMonth();
  while (cursor.getUTCMonth() === expectedMonth) {
    const date = cursor.toISOString().slice(0, 10);
    days.push({ date, instruments: grouped.get(date) ?? [] });
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  // Complete the last week so each row represents Monday through Sunday.
  while (days.length % 7) days.push(null);
  return { days, scheduled, withoutDate };
}

export function planningHref(params: PlanningParams, unitId?: string): string {
  const search = new URLSearchParams();
  if (unitId) search.set("unidade", unitId);
  for (const [key, value] of Object.entries(params)) {
    if (value && !(key === "visao" && value === "calendario")) search.set(key, value);
  }
  const query = search.toString();
  return query ? "/planejamento?" + query : "/planejamento";
}
