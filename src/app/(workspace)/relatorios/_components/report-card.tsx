import type { ComponentType, SVGProps } from "react";
import type { ReportDefinition } from "../_lib/report-model";
import type { ExportContext } from "../_lib/report-export";
import { ReportExportButton } from "@/components/shared/report-export-button";

type Icon = ComponentType<SVGProps<SVGSVGElement> & { size?: number }>;

type Props = {
  report: ReportDefinition;
  context: ExportContext;
  icon: Icon;
};

export function ReportCard({ report, context, icon: Icon }: Props) {
  return (
    <article className="report-overview-card">
      <Icon className="report-overview-icon" size={27} strokeWidth={1.8} aria-hidden="true" />
      <h2>{report.title}</h2>
      <p>{report.description}</p>
      <ReportExportButton report={report} context={context} />
    </article>
  );
}
