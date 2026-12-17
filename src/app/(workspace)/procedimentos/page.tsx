import { getWorkspaceContentContext, type WorkspaceScopeQuery } from "@/lib/workspace-content-context";
import { workspaceHref } from "@/lib/workspace-modules";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Empty, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { Badge } from "@/components/ui/badge";
import Link from "next/link";
import type { Metadata } from "next";
import { RecordForm } from "@/components/shared/record-form";
import { createCalibrationProcedure } from "./_actions/procedure-actions";
import { getCalibrationProcedures } from "./_lib/procedure-data";

export const metadata: Metadata = { title: "Procedimentos de calibração | CalibSys" };

export default async function ProceduresPage({ searchParams }: { searchParams: Promise<WorkspaceScopeQuery> }) {
  const { scope, canEdit } = await getWorkspaceContentContext(await searchParams);
  const procedures = await getCalibrationProcedures();
  return (
    <div className="dashboard-page">
      <div className="dashboard-page-heading"><h1>Procedimentos de calibração</h1></div>
      <Card>
        <CardHeader><CardTitle><h2>Procedimentos cadastrados</h2></CardTitle></CardHeader>
        <CardContent className="space-y-4">
          {procedures === null && <Alert variant="destructive"><AlertDescription>Não foi possível consultar os procedimentos.</AlertDescription></Alert>}
          {procedures?.length === 0 && <Empty className="border"><EmptyHeader><EmptyTitle>Nenhum procedimento cadastrado.</EmptyTitle></EmptyHeader></Empty>}
          {!!procedures?.length && (
            <ul className="divide-y divide-border">
              {procedures.map((procedure) => {
                const revision = procedure.revisions[0];
                return (
                  <li key={procedure.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                    <Link href={workspaceHref(`/procedimentos/${procedure.id}`, scope)} className="font-medium underline underline-offset-4">
                      {procedure.code}{revision && ` · ${revision.title}`}
                    </Link>
                    {revision && <Badge variant={revision.published_at ? "secondary" : "outline"}>Revisão {revision.revision} · {revision.published_at ? "Publicada" : "Rascunho"}</Badge>}
                  </li>
                );
              })}
            </ul>
          )}
        </CardContent>
      </Card>
      {canEdit && <Card>
        <CardHeader><CardTitle><h2>Novo procedimento</h2></CardTitle></CardHeader>
        <CardContent className="space-y-4">
          <RecordForm idPrefix="procedure" submitLabel="Criar procedimento" action={createCalibrationProcedure}
            fields={[{ name: "code", label: "Código", maxLength: 80 }, { name: "title", label: "Título", maxLength: 160 }]} />
        </CardContent>
      </Card>}
    </div>
  );
}
