import type { Metadata } from "next";
import { getInstruments } from "./_lib/instrument-data";
import { InstrumentList } from "./_components/instrument-list";
import { InstrumentForm } from "./_components/instrument-form";
import { InstrumentSearchForm } from "./_components/instrument-search-form";

export const metadata: Metadata = {
  title: "Instrumentos | InstruPro 2.0",
  description: "Gestão do inventário de instrumentos e suas faixas de medição.",
};

type SearchParams = {
  q?: string;
  variable?: string;
};

type Props = {
  searchParams: Promise<SearchParams>;
};

export default async function InstrumentosPage({ searchParams }: Props) {
  const params = await searchParams;
  const { instruments, errorMessage } = await getInstruments({
    search: params.q,
    variable: params.variable,
  });

  return (
    <div className="dashboard-page">
      <div className="dashboard-page-heading">
        <div>
          <p className="dashboard-eyebrow">INSTRUPRO 2.0</p>
          <h1>Instrumentos</h1>
          <p className="dashboard-subtitle">
            Cadastre e mantenha o inventário de instrumentos e suas faixas de medição.
          </p>
        </div>
      </div>

      <InstrumentSearchForm
        initialQuery={params.q ?? ""}
        initialVariable={params.variable ?? "Todas"}
      />

      {errorMessage ? (
        <div className="dashboard-empty" role="alert">
          {errorMessage}
        </div>
      ) : (
        <InstrumentList instruments={instruments} />
      )}

      <InstrumentForm mode="create" />
    </div>
  );
}
