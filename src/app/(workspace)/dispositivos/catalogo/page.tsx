import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Empty, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { ArrowLeft, FlaskConical, Plug, Search } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import Link from "next/link";
import type { Metadata } from "next";
import { Button } from "@/components/ui/button";
import catalog from "./_lib/equipment-catalog-data.json";
import { filterEquipmentCatalog } from "./_lib/equipment-catalog";

export const metadata: Metadata = { title: "Catálogo de equipamentos | CalibSys" };

type Props = { searchParams: Promise<{ q?: string | string[] }> };

export default async function EquipmentCatalogPage({ searchParams }: Props) {
  const { q } = await searchParams;
  const query = (typeof q === "string" ? q : q?.[0] ?? "").trim().slice(0, 100);
  const groups = filterEquipmentCatalog(catalog, query);
  const total = catalog.reduce((count, group) => count + group.models.length, 0);
  const matches = groups.reduce((count, group) => count + group.models.length, 0);

  return (
    <div className="dashboard-page">
      <div className="dashboard-page-heading">
        <div>
          <h1>Catálogo de equipamentos</h1>
          <p className="dashboard-subtitle">{total} modelos. Consulte o manual, confira se precisa de driver e abra o diagnóstico quando disponível.</p>
        </div>
        <div className="dashboard-heading-actions">
          <Button variant="outline" render={<Link href="/dispositivos" />}><ArrowLeft aria-hidden="true" /> Voltar a Dispositivos</Button>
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
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-sm font-medium">{equipment.name}</h3>
                    <Badge variant="outline">
                      {equipment.diagnostic
                        ? equipment.diagnostic.serialPilot ? "Piloto COM · teste físico pendente"
                          : equipment.diagnostic.simulated ? "Simulação" : "Diagnóstico disponível · teste físico pendente"
                        : "Somente catálogo"}
                    </Badge>
                  </div>
                  <p className="text-sm text-muted-foreground">{equipment.description}</p>
                  <div className="flex flex-wrap gap-x-3 gap-y-1">
                    {equipment.diagnostic && (
                      <Button size="sm" variant="outline" render={<Link href={equipment.diagnostic.href} />}>
                        {equipment.diagnostic.simulated ? <FlaskConical aria-hidden="true" /> : <Plug aria-hidden="true" />}
                        {equipment.diagnostic.serialPilot ? "Abrir bancada" : equipment.diagnostic.simulated ? "Abrir simulador" : "Testar conexão"}
                      </Button>
                    )}
                    {equipment.sources.map((source) => (
                      <Button key={source.url} size="sm" variant="link" render={<a href={source.url} target="_blank" rel="noreferrer" />}>
                        {source.label}
                      </Button>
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
