import type { jsPDF } from "jspdf";
import { displayReportCell, type ReportDefinition, type ReportPalette } from "./report-model";

type Entry = { label: string; count: number; rejected?: number };
type Chart = { title: string; entries: Entry[]; note?: string; resultSeries?: boolean };
const barLimit = 6;

function distribution(values: unknown[], fallback: string): Entry[] {
  const counts = new Map<string, number>();
  for (const value of values) {
    const label = typeof value === "string" ? value.trim() || fallback : fallback;
    counts.set(label, (counts.get(label) ?? 0) + 1);
  }
  const ordered = Array.from(counts, ([label, count]) => ({ label, count }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, "pt-BR"));
  if (ordered.length <= barLimit) return ordered;
  return [...ordered.slice(0, barLimit - 1), {
    label: "Demais categorias", count: ordered.slice(barLimit - 1).reduce((total, entry) => total + entry.count, 0),
  }];
}

function monthly(values: unknown[], firstMonths: boolean): Entry[] {
  const counts = new Map<string, number>();
  for (const value of values) {
    if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) continue;
    const month = value.slice(0, 7);
    counts.set(month, (counts.get(month) ?? 0) + 1);
  }
  const months = Array.from(counts).sort(([left], [right]) => left.localeCompare(right));
  return (firstMonths ? months.slice(0, barLimit) : months.slice(-barLimit))
    .map(([month, count]) => ({ label: month.slice(5) + "/" + month.slice(0, 4), count }));
}

export function buildReportPdfChart(report: ReportDefinition): Chart | null {
  const section = report.sections[0];
  if (!section || !report.sections.some(({ rows }) => rows.length > 0)) return null;
  const column = (label: string) => {
    const index = section.columns.findIndex((item) => item.label === label);
    return index < 0 ? [] : section.rows.map((row) => row[index]);
  };

  switch (report.filename) {
    case "inventario-instrumentos":
      return { title: "Situação metrológica do inventário", entries: distribution(column("Situação metrológica"), "Sem situação") };
    case "calibracoes-realizadas":
      return { title: "Resultados das calibrações", entries: distribution(column("Resultado"), "Sem resultado") };
    case "calibracoes-vencidas":
      return { title: "Vencimentos em atraso por mês", entries: monthly(column("Próxima calibração"), false), note: "Até 6 meses mais recentes. A tabela contém o período completo." };
    case "instrumentos-reprovados":
      return { title: "Instrumentos reprovados por grandeza", entries: distribution(column("Variável"), "Sem grandeza") };
    case "planejamento-calibracoes":
      return { title: "Vencimentos previstos por mês", entries: monthly(column("Próxima calibração"), true), note: "Até 6 primeiros meses. Consulte as datas na tabela." };
    case "ordens-servico":
      return { title: "Ordens de serviço por estado", entries: distribution(column("Estado"), "Sem estado") };
    case "padroes-utilizados":
      return { title: "Origem da referência nas calibrações", entries: report.sections.map(({ title, rows }) => ({
        label: title === "Referências manuais" ? "Referência manual" : "Certificado vinculado", count: rows.length,
      })) };
    case "indicadores-mensais": {
      const entries = section.rows.slice(-barLimit).flatMap(([month, count, approved, rejected]) =>
        typeof month === "string" && typeof count === "number" && typeof approved === "number" && typeof rejected === "number"
          ? [{ label: month.slice(5) + "/" + month.slice(0, 4), count, rejected }] : []);
      return { title: "Resultados por mês", entries, resultSeries: true, note: "Até 6 meses mais recentes. A tabela contém o período completo." };
    }
    default:
      return null;
  }
}

export function reportPdfChartHeight(chart: Chart): number {
  return (chart.resultSeries ? 16 : 11) + chart.entries.length * 4.6 + (chart.note ? 6 : 3);
}

export function drawReportPdfChart(
  doc: jsPDF, chart: Chart, bounds: { x: number; y: number; width: number }, palette: ReportPalette,
): number {
  const { x, y, width } = bounds;
  const rowHeight = 4.6;
  const bodyTop = y + (chart.resultSeries ? 16 : 11);
  const height = reportPdfChartHeight(chart);
  doc.setDrawColor(palette.line);
  doc.roundedRect(x, y, width, height, 2, 2, "S");
  doc.setFont("helvetica", "bold").setFontSize(10).setTextColor(palette.ink);
  doc.text(chart.title, x + 4, y + 6);
  if (chart.resultSeries) {
    doc.setFont("helvetica", "normal").setFontSize(8);
    doc.setFillColor(palette.primary).rect(x + 4, y + 9, 3, 3, "F");
    doc.text("Aprovadas", x + 9, y + 11.5);
    doc.setFillColor(palette.danger).rect(x + 30, y + 9, 3, 3, "F");
    doc.text("Reprovadas", x + 35, y + 11.5);
  }
  const max = Math.max(1, ...chart.entries.map(({ count }) => count));
  const trackX = x + 60;
  const trackWidth = width - 79;
  doc.setFont("helvetica", "normal").setFontSize(8);
  chart.entries.forEach(({ label, count, rejected }, index) => {
    const rowY = bodyTop + index * rowHeight;
    const lines: string[] = doc.splitTextToSize(label, 52);
    doc.setTextColor(palette.ink);
    doc.text(lines.length > 1 ? lines[0].trimEnd() + "…" : label, x + 4, rowY + 2.8);
    doc.setFillColor(palette.muted).rect(trackX, rowY, trackWidth, 3.1, "F");
    const discarded = rejected ?? 0;
    const goodWidth = trackWidth * (count - discarded) / max;
    if (goodWidth > 0) doc.setFillColor(palette.primary).rect(trackX, rowY, goodWidth, 3.1, "F");
    if (discarded > 0) doc.setFillColor(palette.danger).rect(trackX + goodWidth, rowY, trackWidth * discarded / max, 3.1, "F");
    doc.text(displayReportCell(count), x + width - 4, rowY + 2.8, { align: "right" });
  });
  if (chart.note) doc.setFontSize(7).text(chart.note, x + 4, y + height - 3);
  return y + height + 5;
}
