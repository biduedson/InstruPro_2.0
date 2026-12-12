import { ArrowLeft, FlaskConical, Search } from "lucide-react";
import { readFile } from "node:fs/promises";
import path from "node:path";
import Link from "next/link";
import type { Metadata } from "next";
import { Button } from "@/components/ui/button";
import { filterEquipmentCatalog, parseEquipmentCatalog } from "./_lib/equipment-catalog";

export const metadata: Metadata = { title: "Catálogo de equipamentos | CalibSys" };

type Props = { searchParams: Promise<{ q?: string | string[] }> };

export default async function EquipmentCatalogPage({ searchParams }: Props) {
  const { q } = await searchParams;
  const query = (typeof q === "string" ? q : q?.[0] ?? "").trim().slice(0, 100);
  const markdown = await readFile(path.join(process.cwd(), "CATALOGO_DE_EQUIPAMENTOS_DEVICE_BRIDGE.md"), "utf8");
  const catalog = parseEquipmentCatalog(markdown);
  const groups = filterEquipmentCatalog(catalog, query);
  const total = catalog.reduce((count, group) => count + group.models.length, 0);
  const matches = groups.reduce((count, group) => count + group.models.length, 0);

  return (
    <div className="dashboard-page">
      <div className="dashboard-page-heading">
        <div>
          <h1>Catálogo de equipamentos</h1>
          <p className="dashboard-subtitle">{total} referências documentadas com validação física pendente.</p>
        </div>
        <div className="dashboard-heading-actions">
          <Button variant="outline" render={<Link href="/dispositivos" />}><ArrowLeft aria-hidden="true" /> Voltar a Dispositivos</Button>
          <Button render={<Link href="/dispositivos/cpg2500" />}><FlaskConical aria-hidden="true" /> Bancada CPG2500</Button>
          <Button render={<Link href="/dispositivos/promag-w400" />}><FlaskConical aria-hidden="true" /> Bancada Promag W 400</Button>
          <Button render={<Link href="/dispositivos/keysight-34461a" />}><FlaskConical aria-hidden="true" /> Bancada Keysight 34461A</Button>
        </div>
      </div>
      <form action="/dispositivos/catalogo" method="get" className="dashboard-panel">
        <label htmlFor="equipment-search" className="block text-sm font-medium">Buscar modelo, grandeza ou protocolo</label>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <input id="equipment-search" name="q" defaultValue={query} maxLength={100} type="search"
            className="min-w-[12rem] flex-1 rounded-md border border-border bg-background px-3 py-2 text-sm focus-visible:ring-2 focus-visible:ring-ring" />
          <Button type="submit"><Search aria-hidden="true" /> Buscar</Button>
          {query && <Link href="/dispositivos/catalogo" className="dashboard-inline-link">Limpar</Link>}
        </div>
        {query && <p className="mt-2 text-sm text-muted-foreground" role="status">Resultados encontrados ({matches})</p>}
      </form>
      {groups.length === 0 && <div className="dashboard-empty">Nenhum equipamento corresponde à busca.</div>}
      {groups.map((group) => (
        <section className="dashboard-panel" key={group.title}>
          <div className="dashboard-panel-head"><h2>{group.title}</h2></div>
          <ul className="mt-2 divide-y divide-border">
            {group.models.map((equipment) => (
              <li className="space-y-1 py-3" key={equipment.name}>
                <h3 className="text-sm font-medium">{equipment.name}</h3>
                <p className="text-sm text-muted-foreground">{equipment.description}</p>
                <div className="flex flex-wrap gap-x-3 gap-y-1">
                  {equipment.name === "WIKA PEW-1000" && (
                    <Link href="/dispositivos/pew-1000" className="dashboard-inline-link">Bancada PEW-1000</Link>
                  )}
                  {equipment.name === "Vaisala Indigo520 com BARO-1" && (
                    <Link href="/dispositivos/indigo-520" className="dashboard-inline-link">Bancada Indigo520</Link>
                  )}
                  {equipment.name === "Emerson Rosemount 3051" && (
                    <Button size="sm" variant="outline" render={<Link href="/dispositivos/rosemount-3051" />}>
                      <FlaskConical aria-hidden="true" /> Bancada Rosemount 3051
                    </Button>
                  )}
                  {equipment.sources.map((source) => (
                    <a key={source.url} href={source.url} className="dashboard-inline-link">{source.label}</a>
                  ))}
                </div>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
