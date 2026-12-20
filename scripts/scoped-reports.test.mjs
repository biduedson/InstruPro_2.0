import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { registerHooks } from "node:module";
import { fileURLToPath } from "node:url";
import { test } from "node:test";

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith("@/")) {
      return nextResolve(new URL("../src/" + specifier.slice(2) + ".ts", import.meta.url).href, context);
    }
    if (specifier.startsWith(".") && context.parentURL) {
      const file = new URL(specifier + ".ts", context.parentURL);
      if (existsSync(fileURLToPath(file))) return nextResolve(file.href, context);
    }
    return nextResolve(specifier, context);
  },
});

const base = "../src/app/(workspace)/relatorios/_lib/";
const { buildScopedReport } = await import(base + "scoped-report-model.ts");
const { reportSelection, reportHref } = await import(base + "report-selection.ts");
const { generateExcel, generatePdf } = await import(base + "report-export.ts");
const { buildReportPdfChart } = await import(base + "report-pdf-chart.ts");
const today = "2026-12-13";
const scope = "Unidade Teste";
const context = { company: "Empresa", author: "Teste", referenceDate: today, generatedAt: new Date("2026-12-13T15:00:00Z") };
const palette = { ink: "#182632", primary: "#225599", paper: "#ffffff", muted: "#65717f", line: "#c0c3c7",
  success: "#008044", danger: "#b00020", warning: "#6f5400" };

function instrument(id, area, criticality, due, result = "Aprovado") {
  return {
    id, tag: id, area, criticality, description: "Transmissor", location: "Bancada", manufacturer: "Acme",
    model: "T-1", serial_number: "S1", variable: "Pressão", range_min: 0, range_max: 100, unit: "bar",
    output_signal: "4–20 mA", tolerance: 1, frequency_months: 12, last_calibration: "2025-12-12",
    next_calibration: due, technician: "Técnico", last_result: result, operational_status: "Em serviço",
  };
}

function execution(certificate, day, options = {}) {
  return {
    id: certificate, certificate_number: certificate, execution_date: day, technician: "Técnico",
    company: "Empresa", client: "Cliente", result: "Aprovado", max_error: 0.2,
    standard: "Padrão manual", traceability: "Cadeia", procedure: "Comparação",
    ambient_temperature: "21 C", humidity: "50%", observations: "",
    snapshot: instrument("R-01", "Área histórica", "Alta", null), reference_snapshot: null,
    points: [{ reference: 20, indicated: 20.1, uncertainty: 0.1, phase: "As Found", cycle: "Ascendente", signal: null }],
    ...options,
  };
}

function order(number, instrumentId, due, state, certificate) {
  return {
    number, instrument_id: instrumentId, due_on: due, state, title: "SERVICE-" + number, instrument_tag: instrumentId,
    requester_name: "Solicitante", executor_name: "Executor", priority: "high",
    calibration: certificate ? { certificate_number: certificate } : null,
  };
}

const selected = (relatorio, options = {}) => reportSelection.parse({ relatorio, ...options });
const makeReport = (selection, instruments = [], history = [], orders = []) =>
  buildScopedReport(selection, instruments, history, orders, today, scope);

test("overdue report applies the dashboard status, inclusive dates and asset filters", () => {
  const assets = [
    instrument("VENC-01", "Linha A", "Alta", "2026-12-12"),
    instrument("REPR-01", "Linha A", "Alta", "2026-12-12", "Reprovado"),
    instrument("HOJE", "Linha A", "Alta", today),
    instrument("OUTRA-AREA", "Linha B", "Alta", "2026-12-12"),
    instrument("SEM-CRITICIDADE", "Linha A", null, "2026-12-12"),
  ];
  const report = makeReport(selected("calibracoes-vencidas", {
    area: "Linha A", criticidade: "Alta", de: "2026-12-12", ate: today,
  }), assets);
  assert.deepEqual(report.sections[0].rows.map((row) => row[0]), ["VENC-01"]);
  assert.equal(report.summary.find((item) => item.label === "Vencidos").value, 1);
  assert.match(report.filters, /Linha A/);
});

test("history and monthly conformity use historical criteria and the persisted result", () => {
  const assets = [instrument("R-01", "Cadastro atual", "Baixa", "2026-12-12")];
  const history = [
    execution("CAL-OLD", "2026-11-30"),
    execution("CAL-START", "2026-12-01"),
    execution("CAL-END", today, { result: "Reprovado" }),
    execution("CAL-AFTER", "2026-12-14"),
  ];
  const period = { area: "Área histórica", criticidade: "Alta", de: "2026-12-01", ate: today };
  const report = makeReport(selected("calibracoes-realizadas", { ...period, resultado: "Reprovado" }), assets, history);
  assert.deepEqual(report.sections[0].rows.map((row) => row[0]), ["CAL-END"]);
  assert.equal(report.summary.find((item) => item.label === "Reprovadas").value, 1);
  const trend = makeReport(selected("indicadores-mensais", period), assets, history);
  assert.deepEqual(trend.sections[0].rows, [["2026-12", 2, 1, 1, 50]]);
  assert.deepEqual(buildReportPdfChart(trend).entries, [{ label: "12/2026", count: 2, rejected: 1 }]);
});

test("reference report uses captured certificate data and preserves manual evidence separately", () => {
  const reference = {
    standard_code: "REF-01", certificate_number: "REF-CERT-11", revision: 2, issuer: "Laboratório",
    valid_until: "2028-01-15", uncertainty: 0.02, unit: "bar", traceability: "Cadeia congelada",
  };
  const history = [
    execution("SIGNED-01", today, { reference_snapshot: reference }),
    execution("MANUAL-01", today),
  ];
  const report = makeReport(selected("padroes-utilizados"), [], history);
  assert.deepEqual(report.sections[0].rows[0].slice(0, 5), ["SIGNED-01", today, "REF-01", "REF-CERT-11", 2]);
  assert.equal(report.sections[1].rows[0][0], "MANUAL-01");
  assert.equal(report.summary.find((item) => item.label === "Com referência vinculada").value, 1);
  const manualOnly = makeReport(selected("padroes-utilizados"), [], [history[1]]);
  assert.deepEqual(buildReportPdfChart(manualOnly).entries, [
    { label: "Certificado vinculado", count: 0 },
    { label: "Referência manual", count: 1 },
  ]);
});

test("malformed historical evidence cannot silently produce an incomplete export", () => {
  const history = [execution("BAD-01", today, { points: [{ reference: "invalid" }] })];
  assert.equal(makeReport(selected("calibracoes-realizadas"), [], history), null);
  assert.equal(reportSelection.safeParse({ de: "2026-12-14", ate: today }).success, false);
});

test("order filters, navigation, Excel and PDF share the same rows and certificate", async () => {
  const assets = [
    instrument("R-01", "Linha A", "Alta", today),
    instrument("R-02", "Linha B", "Alta", today),
  ];
  const selection = selected("ordens-servico", { de: "2026-12-01", ate: today, estado: "completed", area: "Linha A" });
  const report = makeReport(selection, assets, [], [
    order(701, "R-01", today, "completed", "CERT-KEEP"),
    order(702, "R-01", today, "open", null),
    order(703, "R-02", today, "completed", "CERT-OTHER"),
    order(704, "R-01", "2026-12-14", "completed", "CERT-OUTSIDE"),
  ]);
  assert.deepEqual(report.sections[0].rows.map((row) => row[0]), [701]);
  assert.equal(report.sections[0].rows[0][8], "CERT-KEEP");
  assert.equal(report.summary[0].value, 1);
  const link = new URL(reportHref(selection, 2, 3), "http://localhost");
  assert.equal(link.searchParams.get("estado"), "completed");
  assert.equal(link.searchParams.get("area"), "Linha A");
  assert.equal(link.searchParams.get("pagina"), "3");
  const [excel, pdf] = await Promise.all([generateExcel(report, context, palette), generatePdf(report, context, palette)]);
  const { default: ExcelJS } = await import("exceljs");
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(Buffer.from(await excel.arrayBuffer()));
  const detail = workbook.worksheets[1];
  assert.equal(detail.getCell("A7").value, 701);
  assert.equal(detail.getCell("I7").value, "CERT-KEEP");
  assert.equal(detail.getCell("A8").value, null);
  assert.equal(workbook.getWorksheet("Resumo").getCell("B9").value, report.filters);

  const contents = await pdf.text();
  assert.ok(contents.startsWith("%PDF-"));
  assert.match(contents, /CERT-KEEP/);
  assert.match(contents, /Ordens de servi.o por estado/);
  assert.match(contents, /Unidade Teste/);
  assert.doesNotMatch(contents, /CERT-OTHER|CERT-OUTSIDE/);
});
