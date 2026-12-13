"use client";

import { authorizeAuditedExport } from "@/app/_actions/audit-access-actions";
import { Button, buttonVariants } from "@/components/ui/button";
import { useEffect, useRef, useState } from "react";
import { ChevronDown, Download, FileSpreadsheet, FileText } from "lucide-react";
import type { ExportContext } from "@/app/(workspace)/relatorios/_lib/report-export";
import { generateExcel, generatePdf, readExportPalette } from "@/app/(workspace)/relatorios/_lib/report-export";
import type { ReportDefinition } from "@/app/(workspace)/relatorios/_lib/report-model";

type Format = "xlsx" | "pdf";

export function ReportExportButton({
  report,
  context,
  label = "Exportar",
  workspaceUnitId,
}: {
  report: ReportDefinition;
  context: ExportContext;
  label?: string;
  workspaceUnitId?: string;
}) {
  const menuRef = useRef<HTMLDetailsElement>(null);
  const [busy, setBusy] = useState<Format | null>(null);
  const [prepared, setPrepared] = useState<{ url: string; filename: string; format: Format } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => () => {
    if (prepared) URL.revokeObjectURL(prepared.url);
  }, [prepared]);

  async function prepare(format: Format) {
    menuRef.current?.removeAttribute("open");
    setBusy(format);
    setPrepared(null);
    setError(null);
    try {
      const palette = readExportPalette();
      const blob = format === "pdf"
        ? await generatePdf(report, context, palette)
        : await generateExcel(report, context, palette);
      const audit = await authorizeAuditedExport({ kind: "report", unitId: workspaceUnitId, report: report.filename, format });
      if (!audit.allowed) {
        setError("N?o foi poss?vel autorizar a exporta??o.");
        return;
      }
      setPrepared({ url: URL.createObjectURL(blob), filename: `${report.filename}.${format}`, format });
    } catch {
      setError(`Não foi possível preparar o arquivo ${format.toUpperCase()}.`);
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="relative">
      <details ref={menuRef} className="relative">
        <summary className={buttonVariants({ variant: "outline", className: busy ? "pointer-events-none opacity-50" : "cursor-pointer [&::-webkit-details-marker]:hidden" })}>
          <Download className="size-4" aria-hidden="true" />
          {busy ? "Preparando…" : label}
          <ChevronDown className="size-3" aria-hidden="true" />
        </summary>
        <div className="absolute right-0 z-30 mt-2 min-w-44 rounded-md border border-border bg-popover p-1 shadow-lg">
          <Button type="button" onClick={() => void prepare("pdf")} variant="ghost" size="sm" className="w-full justify-start" disabled={busy !== null}>
            <FileText className="size-4" aria-hidden="true" /> PDF (.pdf)
          </Button>
          <Button type="button" onClick={() => void prepare("xlsx")} variant="ghost" size="sm" className="w-full justify-start" disabled={busy !== null}>
            <FileSpreadsheet className="size-4" aria-hidden="true" /> Excel (.xlsx)
          </Button>
        </div>
      </details>
      {prepared && <a href={prepared.url} download={prepared.filename} className="mt-2 inline-flex w-full items-center justify-center rounded-md border border-primary px-3 py-2 text-xs font-semibold text-primary hover:bg-muted">Baixar {prepared.format.toUpperCase()}</a>}
      {error && <p role="alert" className="mt-1 text-xs text-danger">{error}</p>}
    </div>
  );
}
