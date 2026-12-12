import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { test } from "node:test";
import ExcelJS from "exceljs";

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === "@/types/calibration") {
      return nextResolve(new URL("../src/types/calibration.ts", import.meta.url).href, context);
    }
    if (specifier === "@/lib/tabular-import") {
      return nextResolve(new URL("../src/lib/tabular-import.ts", import.meta.url).href, context);
    }
    if (specifier === "../../_lib/instrument-schema") return nextResolve(specifier + ".ts", context);
    return nextResolve(specifier, context);
  },
});

const root = "../src/app/(workspace)/instrumentos/importar/_lib/";
const { parseTabularCsv, readTabularFile } = await import("../src/lib/tabular-import.ts");
const { previewInventory, suggestInventoryMapping } = await import(root + "inventory-preview.ts");

const headings = "Tag;Descrição;Área;Variável;Unidade;Faixa mínima;Faixa máxima;Tolerância (%);Frequência (meses)";
const row = "P-01;Indicador;Oficina;Pressão;bar;0;10,5;0,25;12";

function check(contents, existing = []) {
  const sheet = parseTabularCsv(contents);
  return previewInventory(sheet, suggestInventoryMapping(sheet.headers), existing);
}

test("parses CSV in UTF-8 with localized values, escaped quotes and physical line numbers", () => {
  const csv = '\uFEFF' + headings + ';Última calibração\r\nP-01;"Indicador; faixa ""A""\r\nlinha 2";Oficina;pressao;bar;0;10,5;0,25;12;29/02/2024\r\n\r\n' +
    "P-02;Indicador;Oficina;Pressão;bar;-1.5;10;1;24;2026-12-11";
  const result = check(csv);
  assert.deepEqual(result.errors, []);
  const [first, second] = result.rows;
  assert.equal(first.status, "valid");
  assert.equal(first.line, 2);
  assert.equal(first.instrument.description, 'Indicador; faixa "A"\nlinha 2');
  assert.equal(first.instrument.range_min, 0);
  assert.equal(first.instrument.range_max, 10.5);
  assert.equal(first.instrument.tolerance, 0.25);
  assert.equal(first.instrument.last_calibration, "2024-02-29");
  assert.equal(second.line, 5);
  assert.equal(second.instrument.range_min, -1.5);
});

test("accepts comma-separated and tab-separated CSV data, and blocks broken quoting", () => {
  const csv = headings.replaceAll(";", ",") + '\nP-01,Indicador,Oficina,Pressão,bar,0,"10,5",0.25,12';
  assert.equal(check(csv).rows[0].instrument.range_max, 10.5);
  assert.equal(check(headings.replaceAll(";", "\t") + "\n" + row.replaceAll(";", "\t")).rows[0].status, "valid");
  assert.throws(() => parseTabularCsv(headings + '\n"sem final'), /linha 2/);
  assert.throws(() => parseTabularCsv(headings + '\n"final"x'), /Aspas inválidas/);
  assert.throws(() => parseTabularCsv(headings + "\n" + Array(501).fill(row).join("\n")), /500/);
});

test("lets the operator map unknown headers and flags missing or reused columns", () => {
  const sheet = parseTabularCsv(headings.replace("Tag", "Código da planta") + "\n" + row);
  const mapping = suggestInventoryMapping(sheet.headers);
  assert.equal(mapping.tag, undefined);
  assert.match(previewInventory(sheet, mapping, []).errors[0], /Tag/);
  assert.match(previewInventory(sheet, { ...mapping, tag: 1 }, []).errors[0], /mais de um campo/);
  assert.equal(previewInventory(sheet, { ...mapping, tag: 0 }, []).rows[0].status, "valid");
});

test("finds file duplicates, registered tags, unexpected columns and invalid values", () => {
  const csv = headings + ";Próxima calibração\n" + row + ";31/02/2026\n" +
    row.replace(";0;10,5;0,25;12", ";10;5;0;12") + ";2026-12-01;extra\n";
  const { rows } = check(csv, ["P-01"]);
  assert.ok(rows.every((entry) => entry.status === "invalid"));
  assert.ok(rows.every((entry) => entry.errors.some((issue) => issue.includes("repete"))));
  assert.match(rows[0].errors.join(" "), /data válida.*já está cadastrada/);
  assert.match(rows[1].errors.join(" "), /colunas diferentes/);
  assert.match(rows[1].errors.join(" "), /tolerância deve ser maior que zero/);
  assert.match(check(headings + "\n" + row.replace(";0;10,5", ";20;10,5")).rows[0].errors.join(" "), /faixa máxima/);
});

test("reads visible XLSX sheets, preserves numbers and real dates, and rejects formulas in mapped cells", async () => {
  const workbook = new ExcelJS.Workbook();
  workbook.addWorksheet("Oculta", { state: "hidden" });
  const sheet = workbook.addWorksheet("Inventário");
  sheet.addRow(headings.split(";").concat("Última calibração"));
  sheet.addRow(["0007", "Sensor", "Oficina", "Pressão", "bar", 0, 10.5, 0.25, 12, new Date("2026-09-01T00:00:00Z")]);
  sheet.addRow(["0008", "Sensor", "Oficina", "Pressão", "bar", 0, 10.5, { formula: "1/4", result: 0.25 }, 12]);
  const source = await readTabularFile(new File([await workbook.xlsx.writeBuffer()], "inventario.xlsx"));
  assert.deepEqual(source.sheets, ["Inventário"]);
  const loaded = source.readSheet(0);
  const { rows } = previewInventory(loaded, suggestInventoryMapping(loaded.headers), []);
  assert.equal(rows[0].instrument.tag, "0007");
  assert.equal(rows[0].instrument.range_max, 10.5);
  assert.equal(rows[0].instrument.last_calibration, "2026-09-01");
  assert.match(rows[1].errors.join(" "), /sem fórmula/);
});

test("reports invalid files and non-UTF-8 CSV inputs", async () => {
  await assert.rejects(() => readTabularFile(new File([new Uint8Array([0xff])], "legacy.csv")), /UTF-8/);
  await assert.rejects(() => readTabularFile(new File(["texto"], "data.xls")), /\.xlsx/);
  await assert.rejects(() => readTabularFile(new File(["texto"], "data.xlsx")), /pasta de trabalho/);
});
