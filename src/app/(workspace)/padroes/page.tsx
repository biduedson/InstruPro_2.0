import { getWorkspaceContentContext, type WorkspaceScopeQuery } from "@/lib/workspace-content-context";
import { workspaceHref } from "@/lib/workspace-modules";
import type { Metadata } from "next";
import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ReferenceStandardForm } from "./_components/reference-standard-form";
import { getReferenceStandards } from "./_lib/reference-standard-data";

export const metadata: Metadata = {
  title: "Padrões de referência | CalibSys",
  description: "Cadastro de padrões e certificados de referência.",
};

export default async function ReferenceStandardsPage({ searchParams }: { searchParams: Promise<WorkspaceScopeQuery> }) {
  const { scope, canEdit } = await getWorkspaceContentContext(await searchParams);
  const standards = await getReferenceStandards();
  return (
    <div className="dashboard-page">
      <div className="dashboard-page-heading"><h1>Padrões de referência</h1></div>
      <Card className="mb-5">
        <CardHeader><CardTitle><h2 className="font-semibold">Padrões cadastrados</h2></CardTitle></CardHeader>
        {standards === null && <CardContent><Alert variant="destructive"><AlertDescription>Não foi possível consultar os padrões.</AlertDescription></Alert></CardContent>}
        {standards?.length === 0 && <CardContent><p className="text-muted-foreground">Nenhum padrão cadastrado.</p></CardContent>}
        {!!standards?.length && (
          <Table className="min-w-96">
            <TableHeader className="bg-muted/60"><TableRow>
              <TableHead className="pl-4">Padrão</TableHead><TableHead>Faixa</TableHead><TableHead className="pr-4">Estado</TableHead>
            </TableRow></TableHeader>
            <TableBody>
              {standards.map((standard) => (
                <TableRow key={standard.id}>
                  <TableCell className="pl-4 whitespace-normal">
                    <Link className="font-semibold text-primary hover:underline" href={workspaceHref(`/padroes/${standard.id}`, scope)}>
                      {standard.code} · {standard.description}
                    </Link>
                  </TableCell>
                  <TableCell>{standard.range_min} a {standard.range_max} {standard.unit}</TableCell>
                  <TableCell className="pr-4">
                    <Badge variant="secondary" className={standard.status === "Ativo" ? "bg-success-soft text-success" : undefined}>{standard.status}</Badge>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Card>
      {canEdit && <Card>
        <CardHeader><CardTitle><h2 className="font-semibold">Novo padrão</h2></CardTitle></CardHeader>
        <CardContent><ReferenceStandardForm /></CardContent>
      </Card>}
    </div>
  );
}
