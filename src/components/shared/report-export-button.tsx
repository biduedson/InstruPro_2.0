"use client";

import { authorizeAuditedExport } from "@/app/_actions/audit-access-actions";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { useEffect, useState } from "react";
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
  const [busy, setBusy] = useState<Format | null>(null);
  const [prepared, setPrepared] = useState<{ url: string; filename: string; format: Format } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => () => {
    if (prepared) URL.revokeObjectURL(prepared.url);
  }, [prepared]);

  async function prepare(format: Format) {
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
        setError("Não foi possível autorizar a exportação.");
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
      <DropdownMenu modal={false}>
        <DropdownMenuTrigger render={<Button type="button" variant="outline" disabled={busy !== null} />}>
          <Download aria-hidden="true" />
          {busy ? "Preparando…" : label}
          <ChevronDown aria-hidden="true" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="min-w-44">
          <DropdownMenuItem onClick={() => void prepare("pdf")} disabled={busy !== null}>
            <FileText aria-hidden="true" /> PDF (.pdf)
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => void prepare("xlsx")} disabled={busy !== null}>
            <FileSpreadsheet aria-hidden="true" /> Excel (.xlsx)
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      {prepared && (
        <Button
          nativeButton={false}
          role="link"
          variant="outline"
          size="sm"
          className="mt-2 w-full"
          render={<a href={prepared.url} download={prepared.filename} />}
        >
          <Download aria-hidden="true" /> Baixar {prepared.format.toUpperCase()}
        </Button>
      )}
      {error && <Alert variant="destructive" className="mt-2"><AlertDescription>{error}</AlertDescription></Alert>}
    </div>
  );
}
