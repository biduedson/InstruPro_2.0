import { buildReportPdfChart, drawReportPdfChart, reportPdfChartHeight } from "./report-pdf-chart";
import {
  displayReportCell,
  type ReportDefinition,
  type ReportPalette,
} from "./report-model";

export type ExportContext = {
  company: string;
  author: string;
  referenceDate: string;
  generatedAt: Date;
};

export function readExportPalette(): ReportPalette {
  const styles = getComputedStyle(document.documentElement);
  const read = (token: string) => styles.getPropertyValue(`--export-${token}`).trim();
  return {
    ink: read("ink"), primary: read("primary"), paper: read("paper"), muted: read("muted"),
    line: read("line"), success: read("success"), danger: read("danger"), warning: read("warning"),
  };
}

function generatedLabel(date: Date): string {
  return `${new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "short", timeStyle: "short", timeZone: "America/Sao_Paulo",
  }).format(date)} (Brasília)`;
}

function toArgb(color: string): string {
  return `FF${color.replace("#", "")}`;
}

async function loadLogoDataUrl(): Promise<string | null> {
  try {
    const response = await fetch("/logo-calibsys.png");
    if (!response.ok) return null;
    const blob = await response.blob();
    return await new Promise<string | null>((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(typeof reader.result === "string" ? reader.result : null);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

export async function generateExcel(
  report: ReportDefinition,
  context: ExportContext,
  palette: ReportPalette,
): Promise<Blob> {
  const { default: ExcelJS } = await import("exceljs");
  const logoDataUrl = await loadLogoDataUrl();
  const workbook = new ExcelJS.Workbook();
  workbook.creator = context.author || "CalibSys";
  workbook.created = context.generatedAt;
  workbook.title = report.title;
  workbook.subject = report.description;
  const logoId = logoDataUrl ? workbook.addImage({ base64: logoDataUrl, extension: "png" }) : null;

  const summary = workbook.addWorksheet("Resumo");
  summary.columns = [{ width: 34 }, { width: 72 }];
  summary.addRows([
    [" "], [report.title], [report.description], [],
    ["Empresa", context.company || "Não informada"],
    ["Emitido por", context.author || "Não informado"],
    ["Gerado em", generatedLabel(context.generatedAt)],
    ["Data de referência", displayReportCell(context.referenceDate, { label: "", kind: "date" })],
    ["Filtros", report.filters || "Todos os registros"], [],
    ["INDICADOR", "VALOR"], ...report.summary.map((item) => [item.label, item.value]), [],
    ["CONTEÚDO", "REGISTROS"], ...report.sections.map((section) => [section.title, section.rows.length]),
  ]);
  if (logoId !== null) {
    summary.addImage(logoId, { tl: { col: 0, row: 0 }, ext: { width: 220, height: 79 } });
    summary.getRow(1).height = 66;
  } else {
    summary.getRow(1).values = ["CALIBSYS"];
  }
  [2, 3].forEach((row) => summary.mergeCells(row, 1, row, 2));
  summary.eachRow((row, index) => {
    row.font = { name: "Arial", size: 10, color: { argb: toArgb(palette.ink) } };
    row.alignment = { vertical: "middle", wrapText: true };
    if (index === 11 || index === 13 + report.summary.length) {
      row.fill = { type: "pattern", pattern: "solid", fgColor: { argb: toArgb(palette.ink) } };
      row.font = { name: "Arial", size: 10, bold: true, color: { argb: toArgb(palette.paper) } };
    }
  });
  summary.getRow(2).font = { name: "Arial", size: 16, bold: true, color: { argb: toArgb(palette.primary) } };
  summary.views = [{ state: "frozen", ySplit: 1 }];

  report.sections.forEach((section, sectionIndex) => {
    const sheetName = `${sectionIndex + 1} ${section.title}`.replace(/[\\/*?:\[\]]/g, "").slice(0, 31);
    const sheet = workbook.addWorksheet(sheetName);
    const colCount = section.columns.length;
    sheet.columns = section.columns.map((column) => ({ width: column.width ?? (column.kind ? 18 : 25) }));
    sheet.addRows([
      [" "], [section.title], [context.company || "Empresa não informada"],
      [`${generatedLabel(context.generatedAt)} · ${section.rows.length} registros`],
      [section.note || report.filters || report.description], section.columns.map((column) => column.label),
    ]);
    if (logoId !== null) {
      sheet.addImage(logoId, { tl: { col: 0, row: 0 }, ext: { width: 150, height: 54 } });
      sheet.getRow(1).height = 45;
    } else {
      sheet.getRow(1).values = ["CALIBSYS"];
    }
    for (let row = 1; row <= 5; row += 1) sheet.mergeCells(row, 1, row, colCount);
    section.rows.forEach((values) => sheet.addRow(values.map((value, columnIndex) => {
      const column = section.columns[columnIndex];
      if (column?.kind === "date" && typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
        return new Date(`${value}T12:00:00Z`);
      }
      return value;
    })));
    sheet.eachRow((row, rowIndex) => {
      row.font = { name: "Arial", size: 9, color: { argb: toArgb(palette.ink) } };
      row.alignment = { vertical: "middle", wrapText: true };
      if (rowIndex === 6) {
        row.fill = { type: "pattern", pattern: "solid", fgColor: { argb: toArgb(palette.ink) } };
        row.font = { name: "Arial", size: 9, bold: true, color: { argb: toArgb(palette.paper) } };
      } else if (rowIndex === 1) {
        row.fill = { type: "pattern", pattern: "solid", fgColor: { argb: toArgb(palette.paper) } };
      } else if (rowIndex > 6 && rowIndex % 2 === 1) {
        row.fill = { type: "pattern", pattern: "solid", fgColor: { argb: toArgb(palette.muted) } };
      }
      if (rowIndex > 6) row.eachCell((cell, columnIndex) => {
        const column = section.columns[columnIndex - 1];
        if (column?.kind === "date") cell.numFmt = "dd/mm/yyyy";
        if (column?.kind === "number") cell.numFmt = "0.######";
        if (column?.kind) cell.alignment = { vertical: "middle", horizontal: "right", wrapText: true };
        const value = String(cell.value ?? "");
        const tone = ["Aprovado", "Em dia"].includes(value) ? palette.success
          : ["Reprovado", "Vencido"].includes(value) ? palette.danger
          : value === "Próximo do vencimento" ? palette.warning : null;
        if (tone) cell.font = { name: "Arial", size: 9, bold: true, color: { argb: toArgb(tone) } };
      });
    });
    sheet.getRow(2).font = { name: "Arial", size: 15, bold: true, color: { argb: toArgb(palette.primary) } };
    sheet.views = [{ state: "frozen", ySplit: 6 }];
    sheet.autoFilter = { from: { row: 6, column: 1 }, to: { row: Math.max(6, sheet.rowCount), column: colCount } };
    sheet.pageSetup = { paperSize: 9, orientation: "landscape", fitToPage: true, fitToWidth: 1, fitToHeight: 0, printTitlesRow: "1:6" };
    sheet.headerFooter.oddFooter = "&LCALIBSYS&RPágina &P de &N";
  });

  const buffer = await workbook.xlsx.writeBuffer();
  return new Blob([new Uint8Array(buffer)], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
}

export async function generatePdf(
  report: ReportDefinition,
  context: ExportContext,
  palette: ReportPalette,
): Promise<Blob> {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([
    import("jspdf"), import("jspdf-autotable"),
  ]);
  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
  doc.setProperties({ title: report.title, author: context.author || "CalibSys", subject: report.description });
  const width = doc.internal.pageSize.getWidth();
  const height = doc.internal.pageSize.getHeight();
  const margin = 12;
  const contentWidth = width - 2 * margin;
  const navy = "#132842";
  const accent = "#4391d1";
  const logoDataUrl = await loadLogoDataUrl();
  const brandedPages = new Set<number>();
  const drawHeader = () => {
    const page = doc.getCurrentPageInfo().pageNumber;
    if (brandedPages.has(page)) return;
    brandedPages.add(page);
    doc.setFillColor(navy).roundedRect(margin, 9, contentWidth, 19, 2, 2, "F");
    doc.setFillColor(accent).rect(margin + 2, 9, contentWidth - 4, 0.9, "F");
    doc.setTextColor(palette.paper).setFont("helvetica", "bold").setFontSize(12);
    if (logoDataUrl) {
      doc.setFillColor(palette.paper).roundedRect(margin + 4, 12, 30, 12.5, 1.3, 1.3, "F");
      doc.addImage(logoDataUrl, "PNG", margin + 5, 13, 28, 10.1, "calibsys-logo", "FAST");
    } else {
      doc.text("CalibSys", margin + 4, 20);
    }
    doc.setFontSize(8).text("RELATÓRIO TÉCNICO", width - margin - 4, 16, { align: "right" });
    doc.setFontSize(15).text(report.title, width - margin - 4, 22.5, { align: "right" });
  };
  drawHeader();

  const metadata = [
    ["Empresa", context.company || "Não informada"],
    ["Responsável pela emissão", context.author || "Não informado"],
    ["Data de referência", displayReportCell(context.referenceDate, { label: "", kind: "date" })],
    ["Emissão", generatedLabel(context.generatedAt)],
  ];
  const metaColumnWidth = contentWidth / metadata.length;
  doc.setFont("helvetica", "normal").setFontSize(9);
  const metaText = metadata.map(([label, value]) => ({
    label, lines: doc.splitTextToSize(value, metaColumnWidth - 8) as string[],
  }));
  const metaHeight = 12 + (Math.max(...metaText.map(({ lines }) => lines.length)) - 1) * 4;
  doc.setFillColor(palette.muted).roundedRect(margin, 30, contentWidth, metaHeight, 1.8, 1.8, "F");
  metaText.forEach(({ label, lines }, index) => {
    const x = margin + index * metaColumnWidth + 4;
    doc.setTextColor(palette.primary).setFont("helvetica", "bold").setFontSize(7).text(label.toUpperCase(), x, 34.5);
    doc.setTextColor(palette.ink).setFont("helvetica", "normal").setFontSize(9).text(lines, x, 39);
  });

  let y = 30 + metaHeight + 6;
  const writeLines = (value: string) => {
    doc.setFont("helvetica", "normal").setFontSize(8).setTextColor(palette.ink);
    const lines: string[] = doc.splitTextToSize(value, contentWidth);
    for (const line of lines) {
      if (y > height - 20) { doc.addPage(); drawHeader(); y = 35; }
      doc.setFont("helvetica", "normal").setFontSize(8).setTextColor(palette.ink).text(line, margin, y);
      y += 4;
    }
  };
  writeLines(report.description);
  if (report.filters) writeLines("Filtros: " + report.filters);
  y += 2;

  if (report.summary.length > 0) {
    const gap = 3;
    const boxWidth = (contentWidth - (report.summary.length - 1) * gap) / report.summary.length;
    doc.setFont("helvetica", "bold").setFontSize(8);
    const indicators = report.summary.map(({ label, value }) => ({
      label: doc.splitTextToSize(label.toUpperCase(), boxWidth - 8) as string[], value,
    }));
    const labelsHeight = Math.max(...indicators.map(({ label }) => label.length)) * 3.3;
    const cardHeight = labelsHeight + 10;
    if (y + cardHeight > height - 18) { doc.addPage(); drawHeader(); y = 35; }
    indicators.forEach(({ label, value }, index) => {
      const x = margin + index * (boxWidth + gap);
      doc.setDrawColor(palette.line).roundedRect(x, y, boxWidth, cardHeight, 1.8, 1.8, "S");
      doc.setFillColor(accent).rect(x + 1.7, y, boxWidth - 3.4, 0.8, "F");
      doc.setTextColor(palette.primary).setFontSize(8).setFont("helvetica", "bold").text(label, x + 4, y + 5);
      doc.setTextColor(palette.ink).setFontSize(14).text(displayReportCell(value), x + 4, y + labelsHeight + 7);
    });
    y += cardHeight + 5;
  }

  const chart = buildReportPdfChart(report);
  if (chart?.entries.some(({ count }) => count > 0)) {
    const chartHeight = reportPdfChartHeight(chart);
    if (y + chartHeight > height - 18) { doc.addPage(); drawHeader(); y = 35; }
    y = drawReportPdfChart(doc, chart, { x: margin, y, width: contentWidth }, palette);
  }

  const percentage = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 2 });
  for (const section of report.sections) {
    const headingY = 10;
    doc.setFontSize(8);
    const note: string[] = section.note ? doc.splitTextToSize(section.note, contentWidth) : [];
    if (y + headingY + note.length * 4 + 18 > height - 14) { doc.addPage(); drawHeader(); y = 35; }
    doc.setFillColor(palette.muted).rect(margin, y, contentWidth, 8, "F");
    doc.setFillColor(accent).rect(margin, y, 1, 8, "F");
    doc.setTextColor(palette.ink).setFont("helvetica", "bold").setFontSize(10);
    doc.text(section.title, margin + 4, y + 5.1);
    doc.setFont("helvetica", "normal").setFontSize(8);
    doc.text(displayReportCell(section.rows.length) + (section.rows.length === 1 ? " registro" : " registros"), width - margin - 4, y + 5.1, { align: "right" });
    y += headingY;
    if (section.note) { writeLines(section.note); y += 1; }
    if (!section.rows.length) { writeLines("Nenhum registro para os filtros selecionados."); y += 6; continue; }

    let finalY = y;
    autoTable(doc, {
      head: [section.columns.map((column) => column.label)],
      body: section.rows.map((row) => row.map((value, index) =>
        section.columns[index]?.label === "Aprovação (%)" && typeof value === "number"
          ? percentage.format(value) : displayReportCell(value, section.columns[index]))),
      startY: y, margin: { left: margin, right: margin, top: 34, bottom: 17 },
      theme: "grid", rowPageBreak: "avoid", showHead: "everyPage",
      styles: { font: "helvetica", fontSize: 7.5, cellPadding: { top: 1.5, right: 2, bottom: 1.5, left: 2 }, textColor: palette.ink, lineColor: palette.line, lineWidth: 0.14, overflow: "linebreak" },
      headStyles: { fillColor: navy, textColor: palette.paper, fontStyle: "bold" },
      alternateRowStyles: { fillColor: palette.muted },
      willDrawPage: drawHeader,
      didDrawPage: (data) => { finalY = data.cursor?.y ?? finalY; },
      didParseCell: (data) => {
        if (data.section !== "body") return;
        const column = section.columns[data.column.index];
        if (column?.kind === "number") data.cell.styles.halign = "right";
        const status = data.cell.text.join("");
        if (["Aprovado", "Em dia"].includes(status)) data.cell.styles.textColor = palette.success;
        if (["Reprovado", "Vencido"].includes(status)) data.cell.styles.textColor = palette.danger;
        if (status === "Próximo do vencimento") data.cell.styles.textColor = palette.warning;
      },
    });
    y = finalY + 9;
  }

  const pageCount = doc.getNumberOfPages();
  for (let page = 1; page <= pageCount; page += 1) {
    doc.setPage(page).setDrawColor(palette.line).line(margin, height - 12, width - margin, height - 12);
    doc.setTextColor(palette.ink).setFont("helvetica", "normal").setFontSize(7);
    doc.text("CalibSys · Dados do workspace na data de emissão.", margin, height - 7);
    doc.text(`Página ${page} de ${pageCount}`, width - margin, height - 7, { align: "right" });
  }
  return doc.output("blob");
}

export type { ReportPalette };
