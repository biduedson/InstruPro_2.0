import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { instrumentDetailPath } from "@/lib/instrument-path";
import { formatDateLabel } from "@/types/calibration";
import { getInstrumentCalibrationHistory, instrumentCalibrationPageSize } from "../_lib/instrument-calibration-history";

type Props = { id: string; unitId: string | null; page: number };

export async function InstrumentCalibrationHistory({ id, unitId, page }: Props) {
  const result = await getInstrumentCalibrationHistory(id, unitId, page);
  const pages = Math.max(1, Math.ceil((result?.total ?? 0) / instrumentCalibrationPageSize));
  function pageHref(targetPage: number): string {
    return instrumentDetailPath(id) + "?paginaCalibracoes=" + targetPage + "#calibracoes-historico";
  }

  return (
    <section id="calibracoes-historico" className="dashboard-panel space-y-3" aria-labelledby="instrument-calibration-title">
      <h2 id="instrument-calibration-title" className="text-lg font-semibold">Histórico de calibrações liberadas</h2>
      {!result ? <p role="alert">Não foi possível consultar o histórico de calibração.</p>
        : result.items.length === 0 ? <p>Nenhuma calibração liberada nesta página.</p>
        : <div className="dashboard-table-frame"><div className="dashboard-table-scroll">
          <table className="dashboard-table">
            <thead><tr><th scope="col">Certificado</th><th scope="col">Execução</th><th scope="col">Resultado</th></tr></thead>
            <tbody>{result.items.map((item) => {
              const query = new URLSearchParams({ id: item.id });
              if (unitId) query.set("unidade", unitId);
              return <tr key={item.id}>
                <td><Link className="dashboard-tag" href={"/certificados?" + query}>{item.certificate_number}</Link></td>
                <td>{formatDateLabel(item.execution_date)}</td><td>{item.result}</td>
              </tr>;
            })}</tbody>
          </table>
        </div></div>}
      {result && (pages > 1 || page > 1) && <nav className="flex flex-wrap items-center gap-2" aria-label="Páginas do histórico">
        {page > 1 && <Button variant="outline" render={<Link href={pageHref(Math.min(page - 1, pages))} />}>
          <ChevronLeft aria-hidden="true" /> Anterior
        </Button>}
        {page <= pages && <span className="text-sm">Página {page} de {pages}</span>}
        {page < pages && <Button variant="outline" render={<Link href={pageHref(page + 1)} />}>
          Próxima <ChevronRight aria-hidden="true" />
        </Button>}
      </nav>}
    </section>
  );
}
