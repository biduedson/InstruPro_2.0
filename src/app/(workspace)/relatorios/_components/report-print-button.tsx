import { AuditedPrintButton } from "@/components/shared/audited-print-button";

export function ReportPrintButton() {
  return <AuditedPrintButton label="Imprimir" target={{ kind: "report", report: "relatorios", format: "print" }} />;
}
