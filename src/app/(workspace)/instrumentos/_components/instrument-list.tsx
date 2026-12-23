import { Inbox } from "lucide-react";
import type { Instrument } from "@/types/calibration";
import { Card, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Table, TableBody, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { InstrumentFormDialog } from "./instrument-form-dialog";
import { InstrumentInventoryRow } from "./instrument-inventory-row";

type Props = {
  instruments: Instrument[];
  today: string;
  planning?: boolean;
  totalCount?: number;
  canEdit?: boolean;
  workspaceUnitId?: string;
};

export function InstrumentList({
  instruments,
  today,
  planning = false,
  totalCount = instruments.length,
  canEdit = true,
  workspaceUnitId,
}: Props) {
  const hasResults = totalCount > 0;

  return (
    <Card className="min-w-0 gap-0">
      <CardHeader className="pb-4">
        <CardTitle>
          <h2 className="font-semibold">
            {planning ? "Agenda de vencimentos" : workspaceUnitId ? "Inventário da unidade" : "Inventário pessoal"}
          </h2>
        </CardTitle>
        {planning && <CardDescription>Prazos do inventário ordenados por data.</CardDescription>}
      </CardHeader>
      {instruments.length > 0 ? (
        <Table aria-label={planning ? "Agenda de vencimentos" : "Inventário de instrumentos"} className="table-fixed">
          <TableHeader className="border-t bg-muted/65 [&_th]:text-xs [&_th]:text-muted-foreground">
            <TableRow>
              <TableHead scope="col" className="pl-4 lg:w-[14%]">TAG</TableHead>
              <TableHead scope="col" className="hidden lg:table-cell">Instrumento</TableHead>
              <TableHead scope="col" className="hidden w-[15%] lg:table-cell">Área</TableHead>
              <TableHead scope="col" className="hidden w-[16%] whitespace-normal lg:table-cell">{planning ? "Vencimento" : "Próxima calibração"}</TableHead>
              <TableHead scope="col" className="hidden w-[16%] lg:table-cell">Situação</TableHead>
              <TableHead scope="col" className="w-32 pr-4 text-right sm:w-40 xl:w-44">Ações</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {instruments.map((instrument) => (
              <InstrumentInventoryRow
                key={instrument.id}
                instrument={instrument}
                today={today}
                canEdit={canEdit}
              />
            ))}
          </TableBody>
        </Table>
      ) : (
        <Empty className="rounded-none border-x-0 border-b-0 py-8">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <Inbox aria-hidden="true" />
            </EmptyMedia>
            <EmptyTitle>{hasResults ? "Nenhum instrumento encontrado" : "Inventário vazio"}</EmptyTitle>
            <EmptyDescription>
              {hasResults
                ? "Ajuste a busca ou os filtros para ver resultados."
                : canEdit
                  ? "Cadastre o primeiro instrumento deste inventário."
                  : "Nenhum instrumento cadastrado neste inventário."}
            </EmptyDescription>
          </EmptyHeader>
          {canEdit && !hasResults && (
            <EmptyContent>
              <InstrumentFormDialog mode="create" label="Cadastrar instrumento" workspaceUnitId={workspaceUnitId} />
            </EmptyContent>
          )}
        </Empty>
      )}
      <CardFooter className="flex-wrap justify-between gap-2 text-xs text-muted-foreground">
        <span>{planning ? "Ordenados por vencimento" : "Ordenados por TAG"}</span>
        <span>{instruments.length} de {totalCount} instrumentos</span>
      </CardFooter>
    </Card>
  );
}
