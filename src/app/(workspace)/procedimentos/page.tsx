import Link from "next/link";
import type { Metadata } from "next";
import { RecordForm } from "@/components/shared/record-form";
import { createCalibrationProcedure } from "./_actions/procedure-actions";
import { getCalibrationProcedures } from "./_lib/procedure-data";

export const metadata: Metadata = { title: "Procedimentos de calibração | CalibSys" };

export default async function ProceduresPage() {
  const procedures = await getCalibrationProcedures();
  return (
    <div className="dashboard-page">
      <div className="dashboard-page-heading"><h1>Procedimentos de calibração</h1></div>
      <section className="dashboard-panel space-y-4">
        <h2 className="font-semibold">Procedimentos cadastrados</h2>
        {procedures === null && <p role="alert">Não foi possível consultar os procedimentos.</p>}
        {procedures?.length === 0 && <p>Nenhum procedimento cadastrado.</p>}
        {!!procedures?.length && (
          <ul className="divide-y divide-border">
            {procedures.map((procedure) => {
              const revision = procedure.revisions[0];
              return (
                <li key={procedure.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                  <Link href={`/procedimentos/${procedure.id}`} className="font-medium underline underline-offset-4">
                    {procedure.code}{revision && ` · ${revision.title}`}
                  </Link>
                  {revision && <span className="text-sm text-muted-foreground">Revisão {revision.revision} · {revision.published_at ? "Publicada" : "Rascunho"}</span>}
                </li>
              );
            })}
          </ul>
        )}
      </section>
      <section className="dashboard-panel space-y-4">
        <h2 className="font-semibold">Novo procedimento</h2>
        <RecordForm idPrefix="procedure" submitLabel="Criar procedimento" action={createCalibrationProcedure}
          fields={[{ name: "code", label: "Código", maxLength: 80 }, { name: "title", label: "Título", maxLength: 160 }]} />
      </section>
    </div>
  );
}
