import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { test } from "node:test";
import ExcelJS from "exceljs";

registerHooks({
  resolve(specifier, context, nextResolve) {
    const aliases = { "@/types/calibration": "types/calibration.ts", "@/lib/tabular-import": "lib/tabular-import.ts" };
    if (aliases[specifier]) return nextResolve(new URL("../src/" + aliases[specifier], import.meta.url).href, context);
    return nextResolve(specifier, context);
  },
});

const { parseTabularCsv, readTabularFile } = await import("../src/lib/tabular-import.ts");
const { previewMeasurementFile, suggestMeasurementMapping } =
  await import("../src/app/(workspace)/calibracoes/_lib/measurement-file-preview.ts");
const basicHeaders = "Fase;Sentido;Referência;Indicação;Unidade;Data e hora";
const point = { phase: "As Found", cycle: "Ascendente", reference: 0.30000000000000004, indicated: null };
const row = "As Found;Ascendente;0,3;0,31;bar;11/12/2026 10:30";

function check(text, points, unit = "bar", offset = "-04:00") {
  const sheet = parseTabularCsv(text);
  return previewMeasurementFile(sheet, suggestMeasurementMapping(sheet.headers), points, unit, offset);
}

test("matches a manual point by phase, direction and nominal reference without editing the draft", () => {
  const points = [point, { ...point, cycle: "Descendente" }];
  const before = structuredClone(points);
  const result = check(basicHeaders + "\n" + row, points);
  assert.deepEqual(result.errors, []);
  assert.deepEqual(result.rows[0].issues, []);
  assert.equal(result.rows[0].index, 0);
  assert.equal(result.rows[0].reading.indicated, 0.31);
  assert.equal(result.rows[0].reading.captured_at, "2026-12-11T10:30:00-04:00");
  assert.deepEqual(points, before);
});

test("uses the point and repetition for a published revision and keeps zero indications", () => {
  const points = [
    { ...point, phase: "As Left", point_index: 2, repetition: 1 },
    { ...point, phase: "As Left", point_index: 2, repetition: 2 },
  ];
  const headers = "Fase;Sentido;Ponto;Repetição;Indicação;Unidade;Data e hora";
  const result = check(headers + "\nAs Left;Ascendente;2;2;0;bar;2026-12-11T10:30:00Z", points);
  assert.deepEqual(result.rows[0].issues, []);
  assert.equal(result.rows[0].index, 1);
  assert.equal(result.rows[0].reading.indicated, 0);
  assert.equal(result.rows[0].reading.captured_at, "2026-12-11T10:30:00Z");
  assert.match(check(basicHeaders + "\n" + row, points).errors.join(" "), /Ponto.*Repetição/);
});

test("flags rows with wrong units, duplicates, occupied points and invalid capture times", () => {
  const points = [point, { ...point, reference: 1, indicated: 1.25 }];
  const result = check([basicHeaders, row, row,
    row.replace(";bar;", ";kPa;"),
    row.replace(";0,3;", ";1;"),
    row.replace("11/12/2026", "31/02/2026"),
    row.replace("Ascendente", "Descendente"),
  ].join("\n"), points);
  assert.ok(result.rows.slice(0, 2).every((entry) => entry.issues.some((issue) => /mais de uma linha/.test(issue))));
  assert.match(result.rows[2].issues.join(" "), /unidade do instrumento/);
  assert.match(result.rows[3].issues.join(" "), /já tem indicação/);
  assert.match(result.rows[4].issues.join(" "), /Data e hora da captura/);
  assert.match(result.rows[5].issues.join(" "), /não corresponde à grade/);
});

test("rejects missing reference and ambiguous manual destinations", () => {
  const result = check(basicHeaders + "\n" + row, [point, { ...point }]);
  assert.match(result.rows[0].issues.join(" "), /mais de um ponto/);
  const missing = check(basicHeaders + "\n" + row.replace(";0,3;", ";;"), [point]);
  assert.match(missing.rows[0].issues.join(" "), /Referência — informe/);
  assert.equal(missing.rows[0].index, null);
});

test("uses the selected offset for Excel capture times and rejects formulas in mapped data", async () => {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet("Medições");
  sheet.addRow(basicHeaders.split(";"));
  sheet.addRow(["As Found", "Ascendente", 0.3, 0.31, "bar", new Date("2026-12-11T10:30:00Z")]);
  sheet.addRow(["As Found", "Ascendente", 0.3, { formula: "31/100", result: 0.31 }, "bar", new Date("2026-12-11T10:30:00Z")]);
  const imported = await readTabularFile(new File([await workbook.xlsx.writeBuffer()], "medicoes.xlsx"));
  const source = imported.readSheet(0);
  const result = previewMeasurementFile(source, suggestMeasurementMapping(source.headers), [point], "bar", "-03:00");
  assert.deepEqual(result.rows[0].issues, []);
  assert.equal(result.rows[0].reading.captured_at, "2026-12-11T10:30:00.000-03:00");
  assert.match(result.rows[1].issues.join(" "), /sem fórmula/);
});
