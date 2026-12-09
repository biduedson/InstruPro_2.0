"use client";

import { useEffect, useState } from "react";
import { generateExcel, generatePdf, readExportPalette, type ExportContext } from "../_lib/report-export";
import type { ReportDefinition } from "../_lib/report-model";

type ExportFormat = "xlsx" | "pdf";
type PreparedExport = { format: ExportFormat; blob: Blob; filename: string };

type Props = {
  report: ReportDefinition;
  context: ExportContext;
};

export function ReportExportActions({ report, context }: Props) {
  const [busy, setBusy] = useState<ExportFormat | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [prepared, setPrepared] = useState<PreparedExport | null>(null);
  const [downloadUrl, setDownloadUrl] = useState("");

  useEffect(() => {
    if (!downloadUrl) return;
    return () => URL.revokeObjectURL(downloadUrl);
  }, [downloadUrl]);

  async function prepare(format: ExportFormat) {
    setBusy(format);
    setError(null);
    setPrepared(null);
    setDownloadUrl("");
    try {
      const palette = readExportPalette();
      const blob = format === "xlsx"
        ? await generateExcel(report, context, palette)
        : await generatePdf(report, context, palette);
      const url = URL.createObjectURL(blob);
      setDownloadUrl(url);
      setPrepared({ format, blob, filename: `${report.filename}.${format}` });
    } catch {
      setError(`Não foi possível preparar o arquivo ${format.toUpperCase()}. Tente novamente.`);
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => prepare("xlsx")} disabled={busy !== null} className="rounded-md bg-primary px-3 py-2 text-xs font-semibold text-primary-foreground transition-colors hover:opacity-90 disabled:opacity-50">
          {busy === "xlsx" ? "Preparando Excel…" : "Preparar Excel"}
        </button>
        <button type="button" onClick={() => prepare("pdf")} disabled={busy !== null} className="rounded-md border border-border px-3 py-2 text-xs font-semibold transition-colors hover:bg-muted disabled:opacity-50">
          {busy === "pdf" ? "Preparando PDF…" : "Preparar PDF"}
        </button>
      </div>
      {error && <p className="text-xs text-danger" role="alert">{error}</p>}
      {prepared && downloadUrl && (
        <a href={downloadUrl} download={prepared.filename} className="inline-flex rounded-md border border-primary px-3 py-2 text-xs font-semibold text-primary focus-visible:ring-2 focus-visible:ring-ring">
          Baixar {prepared.format.toUpperCase()}
        </a>
      )}
    </div>
  );
}
