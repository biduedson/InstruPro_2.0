import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { displayReportCell, type ReportDefinition } from "../_lib/report-model";
import { reportHref, type ReportSelection } from "../_lib/report-selection";

const pageSize = 50;

export function ReportPreview({ report, selected }: { report: ReportDefinition; selected: ReportSelection }) {
  const sectionIndex = Math.min(selected.secao, report.sections.length);
  const section = report.sections[sectionIndex - 1];
  if (!section) return null;
  const pages = Math.max(1, Math.ceil(section.rows.length / pageSize));
  const page = Math.min(selected.pagina, pages);
  const first = (page - 1) * pageSize;
  const rows = section.rows.slice(first, first + pageSize);
  return (
    <section className="space-y-3" aria-labelledby="report-preview">
      <h2 id="report-preview" className="text-lg font-semibold">Prévia</h2>
      <p className="text-sm text-muted-foreground">O PDF e o Excel incluem todas as seções e registros dos filtros acima.</p>
      <nav className="flex flex-wrap gap-2" aria-label="Seções do relatório">
        {report.sections.map((item, index) => <Button key={item.title} variant={index + 1 === sectionIndex ? "secondary" : "outline"}
          render={<Link href={reportHref(selected, index + 1)} aria-current={index + 1 === sectionIndex ? "page" : undefined} />}>
          {item.title} · {item.rows.length}
        </Button>)}
      </nav>
      {section.note && <p className="text-sm text-muted-foreground">{section.note}</p>}
      {rows.length ? <div className="dashboard-table-frame">
        <div className="dashboard-table-scroll">
          <table className="dashboard-table">
            <caption className="sr-only">{section.title}</caption>
            <thead><tr>{section.columns.map((column) => <th key={column.label} scope="col">{column.label}</th>)}</tr></thead>
            <tbody>{rows.map((row, index) => <tr key={first + index}>
              {row.map((value, column) => <td key={column}>{displayReportCell(value, section.columns[column])}</td>)}
            </tr>)}</tbody>
          </table>
        </div>
      </div> : <p>Nenhum registro nesta seção para os filtros escolhidos.</p>}
      {pages > 1 && <nav className="flex flex-wrap items-center gap-2" aria-label="Páginas da prévia">
        {page > 1 && <Button variant="outline" render={<Link href={reportHref(selected, sectionIndex, page - 1)} />}>
          <ChevronLeft aria-hidden="true" /> Anterior
        </Button>}
        <span className="text-sm">Página {page} de {pages}</span>
        {page < pages && <Button variant="outline" render={<Link href={reportHref(selected, sectionIndex, page + 1)} />}>
          Próxima <ChevronRight aria-hidden="true" />
        </Button>}
      </nav>}
    </section>
  );
}
