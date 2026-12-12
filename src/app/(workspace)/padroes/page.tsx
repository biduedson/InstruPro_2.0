import type { Metadata } from "next";
import Link from "next/link";
import { ReferenceStandardForm } from "./_components/reference-standard-form";
import { getReferenceStandards } from "./_lib/reference-standard-data";

export const metadata: Metadata = {
  title: "Padrões de referência | CalibSys",
  description: "Cadastro de padrões e certificados de referência.",
};

export default async function ReferenceStandardsPage() {
  const standards = await getReferenceStandards();
  return (
    <div className="dashboard-page">
      <div className="dashboard-page-heading"><h1>Padrões de referência</h1></div>
      <section className="dashboard-panel space-y-4">
        <h2 className="font-semibold">Padrões cadastrados</h2>
        {standards === null && <p role="alert">Não foi possível consultar os padrões.</p>}
        {standards?.length === 0 && <p>Nenhum padrão cadastrado.</p>}
        {!!standards?.length && (
          <ul className="divide-y divide-border">
            {standards.map((standard) => (
              <li key={standard.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                <Link className="font-medium underline underline-offset-4" href={`/padroes/${standard.id}`}>
                  {standard.code} · {standard.description}
                </Link>
                <span className="text-sm text-muted-foreground">
                  {standard.range_min} a {standard.range_max} {standard.unit} · {standard.status}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
      <section className="dashboard-panel space-y-4">
        <h2 className="font-semibold">Novo padrão</h2>
        <ReferenceStandardForm />
      </section>
    </div>
  );
}
