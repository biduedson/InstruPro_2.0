import type { ReportDefinition } from "../_lib/report-model";
import type { ExportContext } from "../_lib/report-export";
import { ReportExportActions } from "./report-export-actions";

export function ReportCard({ report, context }: { report: ReportDefinition; context: ExportContext }) {
  return (
    <article className="dashboard-panel space-y-4">
      <div className="dashboard-panel-head">
        <div>
          <h2>{report.title}</h2>
          <p>{report.description}</p>
        </div>
      </div>
      {report.filters && <p className="rounded-md bg-muted px-3 py-2 text-xs text-muted-foreground">Filtro: {report.filters}</p>}
      <dl className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {report.summary.map((item) => (
          <div key={item.label} className="rounded-md border border-border p-3">
            <dt className="text-xs text-muted-foreground">{item.label}</dt>
            <dd className="mt-1 text-lg font-semibold">{String(item.value ?? "—")}</dd>
          </div>
        ))}
      </dl>
      <ReportExportActions report={report} context={context} />
      <details className="border-t border-border pt-3">
        <summary className="cursor-pointer text-xs font-semibold text-primary">Prévia das seções exportadas</summary>
        <div className="mt-3 space-y-4">
          {report.sections.map((section) => (
            <section key={section.title}>
              <h3 className="mb-2 text-sm font-semibold">{section.title} · {section.rows.length} registros</h3>
              {section.note && <p className="mb-2 text-xs text-muted-foreground">{section.note}</p>}
              <div className="dashboard-table-frame">
                <div className="dashboard-table-scroll">
                  <table className="dashboard-table">
                    <thead><tr>{section.columns.map((column) => <th key={column.label}>{column.label}</th>)}</tr></thead>
                    <tbody>
                      {section.rows.slice(0, 8).map((row, rowIndex) => (
                        <tr key={`${section.title}-${rowIndex}`}>
                          {row.map((value, cellIndex) => <td key={`${section.title}-${rowIndex}-${cellIndex}`}>{value === null ? "—" : String(value)}</td>)}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {!section.rows.length && <div className="dashboard-empty">Nenhum registro para este relatório.</div>}
                </div>
              </div>
              {section.rows.length > 8 && <p className="mt-1 text-xs text-muted-foreground">Prévia dos primeiros 8 registros; a exportação inclui os {section.rows.length} registros.</p>}
            </section>
          ))}
        </div>
      </details>
    </article>
  );
}
