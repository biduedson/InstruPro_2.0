import type { CellValue as ExcelCell } from "exceljs";

export type TabularCell = string | number | Date | null;
type SourceRow = { line: number; cells: TabularCell[]; unsupported?: number[] };
export type TabularSheet = { headers: string[]; rows: SourceRow[]; exactWidth: boolean };
export type TabularFile = { sheets: string[]; readSheet(index: number): TabularSheet };

const MAX_FILE_BYTES = 2 * 1024 * 1024;
const MAX_ROWS = 500;
const MAX_COLUMNS = 64;

function makeSheet(records: SourceRow[], exactWidth: boolean): TabularSheet {
  const [first, ...rows] = records;
  if (!first || !first.cells.some((cell) => cell !== null && String(cell).trim())) {
    throw new Error("Preencha os cabeçalhos na primeira linha.");
  }
  if (first.unsupported?.length) throw new Error("Use cabeçalhos simples, sem fórmulas, imagens ou erros de célula.");
  if (rows.length === 0) throw new Error("Inclua pelo menos uma linha de dados após os cabeçalhos.");
  if (rows.length > MAX_ROWS) throw new Error("O arquivo deve ter até 500 linhas de dados.");
  return { headers: first.cells.map((cell) => String(cell ?? "").trim()), rows, exactWidth };
}

function delimiterFor(text: string): string {
  const counts = new Map([[";", 0], [",", 0], ["\t", 0]]);
  let quoted = false;
  for (const char of text) {
    if (char === '"') quoted = !quoted;
    if (!quoted && char === "\n") break;
    const count = counts.get(char);
    if (!quoted && count !== undefined) counts.set(char, count + 1);
  }
  return [...counts].sort((a, b) => b[1] - a[1])[0][0];
}

export function parseTabularCsv(text: string): TabularSheet {
  const input = text.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  const delimiter = delimiterFor(input);
  const records: SourceRow[] = [];
  let cells: string[] = [];
  let cell = "";
  let state: "start" | "plain" | "quoted" | "closed" = "start";
  let line = 1;
  let firstLine = 1;

  function finishCell() {
    if (cells.length >= MAX_COLUMNS) throw new Error("Use até 64 colunas.");
    cells.push(cell);
    cell = "";
    state = "start";
  }

  function finishRow() {
    finishCell();
    if (firstLine === 1 || cells.some((value) => value.trim())) records.push({ line: firstLine, cells });
    if (records.length > MAX_ROWS + 1) throw new Error("O arquivo deve ter até 500 linhas de dados.");
    cells = [];
    firstLine = line + 1;
  }

  for (let index = 0; index < input.length; index++) {
    const char = input[index];
    if (state === "quoted") {
      if (char === '"' && input[index + 1] === '"') {
        cell += '"';
        index++;
      } else if (char === '"') {
        state = "closed";
      } else {
        cell += char;
      }
    } else if (char === delimiter) {
      finishCell();
    } else if (char === "\n") {
      finishRow();
    } else if (char === '"' && state === "start") {
      state = "quoted";
    } else if (char === '"' || state === "closed") {
      throw new Error("Aspas inválidas no CSV, linha " + firstLine + ".");
    } else {
      cell += char;
      state = "plain";
    }

    if (char === "\n") line++;
  }

  if (state === "quoted") throw new Error("Campo entre aspas sem fechamento na linha " + firstLine + ".");
  if (state !== "start" || cells.length > 0) finishRow();
  return makeSheet(records, true);
}

function excelValue(value: ExcelCell): TabularCell | undefined {
  if (value == null) return null;
  if (typeof value === "string" || typeof value === "number" || value instanceof Date) return value;
  if (typeof value === "object" && "richText" in value) return value.richText.map((part) => part.text).join("");
  if (typeof value === "object" && "hyperlink" in value) return value.text;
}

export async function readTabularFile(file: File): Promise<TabularFile> {
  if (file.size === 0 || file.size > MAX_FILE_BYTES) throw new Error("Selecione um arquivo de até 2 MB com dados.");
  if (/\.csv$/i.test(file.name)) {
    const bytes = await file.arrayBuffer();
    let text: string;
    try {
      text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    } catch {
      throw new Error("Salve o CSV no formato UTF-8 e tente novamente.");
    }
    const sheet = parseTabularCsv(text);
    return { sheets: [file.name], readSheet: () => sheet };
  }

  if (!/\.xlsx$/i.test(file.name)) throw new Error("Selecione um arquivo CSV ou Excel (.xlsx).");
  const { default: ExcelJS } = await import("exceljs");
  const workbook = new ExcelJS.Workbook();
  try {
    await workbook.xlsx.load(await file.arrayBuffer());
  } catch {
    throw new Error("Não foi possível ler a pasta de trabalho. Abra-a no Excel e salve novamente em .xlsx.");
  }
  const sheets = workbook.worksheets.filter((sheet) => sheet.state === "visible");
  if (!sheets.length) throw new Error("Inclua uma aba visível na pasta de trabalho.");

  return {
    sheets: sheets.map((sheet) => sheet.name),
    readSheet(index) {
      const sheet = sheets[index];
      if (!sheet) throw new Error("Selecione uma aba da pasta de trabalho.");
      const records: SourceRow[] = [];
      sheet.eachRow((row, line) => {
        if (records.length > MAX_ROWS) throw new Error("A aba deve ter até 500 linhas de dados.");
        if (row.cellCount > MAX_COLUMNS) throw new Error("Use até 64 colunas.");
        const cells: TabularCell[] = [];
        const unsupported: number[] = [];
        for (let column = 1; column <= row.cellCount; column++) {
          const value = excelValue(row.getCell(column).value);
          if (value === undefined) unsupported.push(column - 1);
          cells.push(value ?? null);
        }
        if (line === 1 || unsupported.length || cells.some((cell) => cell !== null && String(cell).trim())) {
          records.push({ line, cells, unsupported });
        }
      });
      if (records[0]?.line !== 1) throw new Error("Preencha os cabeçalhos na primeira linha.");
      return makeSheet(records, false);
    },
  };
}

export function parseTabularNumber(value: TabularCell): number | null {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value !== "string" || !/^[+-]?(?:\d+(?:[,.]\d+)?|[,.]\d+)$/.test(value)) return null;
  const parsed = Number(value.replace(",", "."));
  return Number.isFinite(parsed) ? parsed : null;
}
