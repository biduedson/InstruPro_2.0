import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Dashboard | InstruPro 2.0",
};

export default function DashboardPage() {
  return (
    <section className="mx-auto max-w-5xl">
      <p className="text-xs font-semibold tracking-[0.16em] text-primary uppercase">
        Workspace
      </p>
      <h1 className="mt-2 text-3xl font-semibold tracking-tight">
        Dashboard
      </h1>
      <p className="mt-3 max-w-2xl text-sm leading-6 text-muted-foreground">
        A estrutura principal do InstruPro está pronta. A visão geral de
        instrumentos e calibrações será construída na próxima etapa.
      </p>
      <div className="mt-8 rounded-xl border border-border bg-card p-6 text-sm text-muted-foreground shadow-sm">
        O workspace autenticado está protegido e pronto para receber os módulos
        de gestão.
      </div>
    </section>
  );
}
