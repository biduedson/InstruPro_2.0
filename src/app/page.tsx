export default function Home() {
  return (
    <main className="min-h-screen bg-slate-950 px-6 py-10 text-slate-100 sm:px-10">
      <div className="mx-auto flex min-h-[calc(100vh-5rem)] w-full max-w-6xl flex-col">
        <header className="flex items-center gap-3">
          <div
            aria-hidden="true"
            className="flex size-11 items-center justify-center rounded-xl bg-cyan-400 font-bold text-slate-950"
          >
            IP
          </div>
          <div>
            <p className="font-semibold tracking-wide">InstruPro</p>
            <p className="text-sm text-slate-400">Versão 2.0</p>
          </div>
        </header>

        <section className="flex flex-1 flex-col justify-center py-16">
          <p className="mb-4 text-sm font-medium uppercase tracking-[0.2em] text-cyan-300">
            Base do sistema
          </p>
          <h1 className="max-w-3xl text-4xl font-semibold tracking-tight sm:text-6xl">
            Gestão de instrumentos e calibrações, em um só lugar.
          </h1>
          <p className="mt-6 max-w-2xl text-lg leading-8 text-slate-400">
            A estrutura inicial do InstruPro 2.0 está pronta. Os módulos serão
            adicionados por etapas, começando pelo fluxo de instrumentos e
            calibrações.
          </p>

          <div className="mt-12 grid gap-4 sm:grid-cols-3">
            {[
              ["01", "Instrumentos"],
              ["02", "Calibrações"],
              ["03", "Certificados e relatórios"],
            ].map(([number, label]) => (
              <div
                key={number}
                className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5"
              >
                <p className="text-sm text-cyan-300">{number}</p>
                <h2 className="mt-3 font-medium text-slate-100">{label}</h2>
                <p className="mt-2 text-sm text-slate-400">
                  Módulo previsto para as próximas etapas.
                </p>
              </div>
            ))}
          </div>
        </section>

        <footer className="border-t border-slate-800 pt-5 text-sm text-slate-500">
          InstruPro 2.0
        </footer>
      </div>
    </main>
  );
}
