import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { test } from "node:test";

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === "@/types/calibration") {
      return nextResolve(new URL("../src/types/calibration.ts", import.meta.url).href, context);
    }
    return nextResolve(specifier, context);
  },
});

const {
  buildPlanningCalendar, filterPlanningInstruments, parsePlanningParams, planningHref, shiftPlanningMonth, summarizePlanningDeadlines,
} = await import("../src/app/(workspace)/planejamento/_lib/planning-calendar.ts");

const today = "2026-12-12";

function instrument(id, next_calibration, fields = {}) {
  return {
    id, tag: id, description: "Transmissor de pressão", manufacturer: "Acme", location: "Bancada",
    area: "Linha A", variable: "Pressão", criticality: "Alta", next_calibration, last_result: "Aprovado", ...fields,
  };
}

test("calendar month follows the operational date and ignores malformed query values", () => {
  const params = parsePlanningParams({
    mes: "2026-13", visao: ["lista", "calendario"], criticality: "extrema", q: ["TAG"], area: "Todas",
  }, today);
  assert.deepEqual(params, {
    q: "", variable: "", status: "", area: "", criticality: "", visao: "calendario", mes: "2026-12",
  });
  assert.equal(parsePlanningParams({ mes: "0000-01" }, today).mes, "2026-12");
});

test("month navigation crosses year boundaries and honors the valid month range", () => {
  assert.equal(shiftPlanningMonth("2026-12", 1), "2027-01");
  assert.equal(shiftPlanningMonth("2026-01", -1), "2025-12");
  assert.equal(shiftPlanningMonth("0001-01", -1), null);
  assert.equal(shiftPlanningMonth("9999-12", 1), null);
});

test("calendar includes leap day and pads to complete Monday-to-Sunday weeks", () => {
  const { days } = buildPlanningCalendar([], "2024-02");
  assert.equal(days.length, 35);
  assert.deepEqual(days.slice(0, 3), [null, null, null]);
  assert.equal(days[3].date, "2024-02-01");
  assert.equal(days.filter(Boolean).at(-1).date, "2024-02-29");
  assert.deepEqual(days.slice(-3), [null, null, null]);
  assert.equal(buildPlanningCalendar([], "2023-02").days.filter(Boolean).length, 28);
});

test("month selection groups due dates, includes overdue records and counts undated records separately", () => {
  const rows = [
    instrument("P-01", "2026-12-01"), instrument("P-02", "2026-12-01"),
    instrument("P-03", "2026-12-31"), instrument("P-04", "2027-01-01"), instrument("P-05", null),
  ];
  const calendar = buildPlanningCalendar(rows, "2026-12");
  assert.deepEqual(calendar.days.find((day) => day?.date === "2026-12-01").instruments.map((item) => item.id), ["P-01", "P-02"]);
  assert.deepEqual(calendar.scheduled.map((item) => item.id), ["P-01", "P-02", "P-03"]);
  assert.equal(calendar.withoutDate, 1);
});

test("filters compose area, criticality, text search and the canonical calibration status", () => {
  const rows = [
    instrument("P-02", "2026-12-09"), instrument("P-01", "2026-12-09"),
    instrument("P-03", "2026-12-08", { area: "Linha B" }),
    instrument("P-04", "2026-12-08", { criticality: "Baixa" }),
    instrument("P-05", "2026-12-08", { last_result: "Reprovado" }),
    instrument("P-06", null, { criticality: null }),
    instrument("P-07", "2026-12-12"),
  ];
  const selected = parsePlanningParams({ q: " acMe ", area: "Linha A", criticality: "Alta", status: "Vencido" }, today);
  assert.deepEqual(filterPlanningInstruments(rows, selected, today).map((item) => item.id), ["P-01", "P-02"]);
  const unclassified = parsePlanningParams({ criticality: "sem", status: "Sem calibração" }, today);
  assert.deepEqual(filterPlanningInstruments(rows, unclassified, today).map((item) => item.id), ["P-06"]);
  const near = parsePlanningParams({ status: "Próximo do vencimento" }, today);
  assert.deepEqual(filterPlanningInstruments(rows, near, today).map((item) => item.id), ["P-07"]);
});

test("deadline indicators count today and the 7- and 30-day boundaries without counting failed instruments", () => {
  const rows = [
    instrument("overdue", "2026-12-26"), instrument("today", "2026-12-27"),
    instrument("day-7", "2027-01-03"), instrument("day-8", "2027-01-04"),
    instrument("day-30", "2027-01-26"), instrument("day-31", "2027-01-27"),
    instrument("undated", null),
    instrument("failed", "2026-12-28", { last_result: "Reprovado" }),
  ];
  assert.deepEqual(summarizePlanningDeadlines(rows, "2026-12-27"), {
    overdue: 1, dueInThirtyDays: 4, dueInSevenDays: 2,
  });
  assert.deepEqual(summarizePlanningDeadlines([], today), {
    overdue: 0, dueInThirtyDays: 0, dueInSevenDays: 0,
  });
});

test("view links preserve scope, month and encoded filters", () => {
  const params = parsePlanningParams({ visao: "lista", area: "Medição & Controle", criticality: "Média" }, today);
  const link = new URL(planningHref(params, "unit-01"), "http://localhost");
  assert.equal(link.pathname, "/planejamento");
  assert.equal(link.searchParams.get("unidade"), "unit-01");
  assert.equal(link.searchParams.get("visao"), "lista");
  assert.equal(link.searchParams.get("area"), "Medição & Controle");
  assert.equal(link.searchParams.get("criticality"), "Média");
  assert.equal(link.searchParams.get("mes"), "2026-12");
});
