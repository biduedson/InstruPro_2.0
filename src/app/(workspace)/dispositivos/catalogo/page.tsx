import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Empty, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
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
      <Card className="px-4">
        <form action="/dispositivos/catalogo" method="get" className="space-y-2">
          <FieldLabel htmlFor="equipment-search">Buscar modelo, grandeza ou protocolo</FieldLabel>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <Input id="equipment-search" name="q" defaultValue={query} maxLength={100} type="search" className="min-w-44 flex-1" />
            <Button type="submit"><Search aria-hidden="true" /> Buscar</Button>
            {query && <Button variant="outline" render={<Link href="/dispositivos/catalogo" />}>Limpar</Button>}
          </div>
          {query && <p className="mt-2 text-sm text-muted-foreground" role="status">Resultados encontrados ({matches})</p>}
        </form>
      </Card>
      {groups.length === 0 && <Empty className="border"><EmptyHeader><EmptyTitle>Nenhum equipamento corresponde à busca.</EmptyTitle></EmptyHeader></Empty>}
      {groups.map((group) => (
        <Card key={group.title}>
          <CardHeader><CardTitle><h2>{group.title}</h2></CardTitle></CardHeader>
          <CardContent>
            <ul className="divide-y divide-border">
              {group.models.map((equipment) => (
                <li className="space-y-1 py-3" key={equipment.name}>
                  <h3 className="text-sm font-medium">{equipment.name}</h3>
                  <p className="text-sm text-muted-foreground">{equipment.description}</p>
                  <div className="flex flex-wrap gap-x-3 gap-y-1">
                    {equipment.name === "WIKA PEW-1000" && (
                      <Button size="sm" variant="outline" render={<Link href="/dispositivos/pew-1000" />}><FlaskConical aria-hidden="true" /> Bancada PEW-1000</Button>
                    )}
                    {equipment.name === "Vaisala Indigo520 com BARO-1" && (
                      <Button size="sm" variant="outline" render={<Link href="/dispositivos/indigo-520" />}><FlaskConical aria-hidden="true" /> Bancada Indigo520</Button>
                    )}
                    {equipment.name === "Emerson Rosemount 3051" && (
                      <Button size="sm" variant="outline" render={<Link href="/dispositivos/rosemount-3051" />}>
                        <FlaskConical aria-hidden="true" /> Bancada Rosemount 3051
                      </Button>
                    )}
                    {equipment.sources.map((source) => (
                      <Button key={source.url} size="sm" variant="link" render={<a href={source.url} />}>{source.label}</Button>
                    ))}
                  </div>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
