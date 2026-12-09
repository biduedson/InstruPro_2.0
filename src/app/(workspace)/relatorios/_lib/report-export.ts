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
  const margin = 14;
  const logoDataUrl = await loadLogoDataUrl();
  const drawHeader = () => {
    doc.setFillColor(palette.ink);
    doc.rect(0, 0, width, 18, "F");
    if (logoDataUrl) {
      doc.setFillColor(palette.paper);
      doc.roundedRect(margin, 3.2, 34, 11.6, 1.4, 1.4, "F");
      doc.addImage(logoDataUrl, "PNG", margin + 0.8, 3.6, 32.4, 10.8);
    } else {
      doc.setTextColor(palette.paper);
      doc.setFont("helvetica", "bold"); doc.setFontSize(10);
      doc.text("CALIBSYS", margin, 11);
    }
    doc.setTextColor(palette.paper);
    doc.setFont("helvetica", "normal"); doc.setFontSize(8);
    doc.text(context.company || "RELATÓRIO TÉCNICO", width - margin, 11, { align: "right" });
    doc.setTextColor(palette.ink);
    doc.setFont("helvetica", "bold"); doc.setFontSize(16);
    doc.text(report.title, margin, 29);
    doc.setFont("helvetica", "normal"); doc.setFontSize(8);
    doc.text(`Referência: ${displayReportCell(context.referenceDate, { label: "", kind: "date" })} | Emissão: ${generatedLabel(context.generatedAt)} | ${context.author || "Responsável não informado"}`, margin, 36);
  };
  drawHeader();
  doc.setTextColor(palette.ink); doc.setFontSize(8);
  const intro = doc.splitTextToSize(`${report.description}${report.filters ? `\nFiltros: ${report.filters}` : ""}`, width - 2 * margin);
  doc.text(intro, margin, 44);
  const summary = report.summary.map((item) => `${item.label}: ${displayReportCell(item.value)}`).join(" | ");
  let y = 50 + intro.length * 4;
  const summaryLines = doc.splitTextToSize(summary, width - 2 * margin - 8);
  doc.setFillColor(palette.muted); doc.rect(margin, y, width - 2 * margin, 8 + summaryLines.length * 4, "F");
  doc.setFont("helvetica", "bold"); doc.text(summaryLines, margin + 4, y + 6);
  y += 14 + summaryLines.length * 4;

  for (const section of report.sections) {
    if (y > height - 48) { doc.addPage(); drawHeader(); y = 45; }
    doc.setTextColor(palette.primary); doc.setFont("helvetica", "bold"); doc.setFontSize(10);
    doc.text(`${section.title} · ${section.rows.length} registros`, margin, y);
    y += 5;
    if (section.note) {
      doc.setTextColor(palette.ink); doc.setFont("helvetica", "normal"); doc.setFontSize(7);
      const note = doc.splitTextToSize(section.note, width - 2 * margin);
      doc.text(note, margin, y); y += note.length * 3.5 + 2;
    }
    let finalY = y;
    autoTable(doc, {
      head: [section.columns.map((column) => column.label)],
      body: section.rows.map((row) => row.map((value, index) => displayReportCell(value, section.columns[index]))),
      startY: y, margin: { left: margin, right: margin, top: 43, bottom: 18 },
      theme: "grid", rowPageBreak: "avoid", showHead: "everyPage",
      styles: { font: "helvetica", fontSize: 7, cellPadding: 2, textColor: palette.ink, lineColor: palette.line, lineWidth: 0.15, overflow: "linebreak" },
      headStyles: { fillColor: palette.ink, textColor: palette.paper, fontStyle: "bold" },
      alternateRowStyles: { fillColor: palette.muted },
      didDrawPage: (data) => {
        finalY = data.cursor?.y ?? finalY;
      },
      didParseCell: (data) => {
        if (data.section !== "body") return;
        const text = data.cell.text.join("");
        if (["Aprovado", "Em dia"].includes(text)) data.cell.styles.textColor = palette.success;
        if (["Reprovado", "Vencido"].includes(text)) data.cell.styles.textColor = palette.danger;
        if (text === "Próximo do vencimento") data.cell.styles.textColor = palette.warning;
      },
    });
    y = finalY + 12;
  }

  const pageCount = doc.getNumberOfPages();
  for (let page = 1; page <= pageCount; page += 1) {
    doc.setPage(page); doc.setDrawColor(palette.line); doc.line(margin, height - 13, width - margin, height - 13);
    doc.setTextColor(palette.ink); doc.setFont("helvetica", "normal"); doc.setFontSize(7);
    doc.text("Fonte: workspace autenticado na data de emissão. Snapshots históricos preservados.", margin, height - 8);
    doc.text(`Página ${page} de ${pageCount}`, width - margin, height - 8, { align: "right" });
  }
  return doc.output("blob");
}

export type { ReportPalette };
