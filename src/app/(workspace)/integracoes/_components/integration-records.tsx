import { ChevronDown } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Empty, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { RecordForm } from "@/components/shared/record-form";
import { integrationLabels } from "@/lib/integration-contract";
import { revokeIntegrationCredential } from "../_actions/integration-actions";
import type {
  IntegrationCredential,
  IntegrationRequest,
} from "../_lib/integration-management-data";

type Props = {
  unitId: string;
  credentials: IntegrationCredential[];
  calls: IntegrationRequest[];
  asOf: number;
};
const dateTime = new Intl.DateTimeFormat("pt-BR", {
  timeZone: "America/Sao_Paulo",
  dateStyle: "short",
  timeStyle: "short",
});

export function IntegrationRecords({
  unitId,
  credentials,
  calls,
  asOf,
}: Props) {
  const credentialLabels = new Map(
    credentials.map((item) => [item.id, item.label]),
  );
  return (
    <>
      <Card role="region" aria-labelledby="integration-credentials">
        <CardHeader>
          <CardTitle>
            <h2 id="integration-credentials">Credenciais</h2>
          </CardTitle>
        </CardHeader>
        <CardContent>
          {credentials.length === 0 ? (
            <Empty className="border">
              <EmptyHeader>
                <EmptyTitle>
                  Nenhuma credencial emitida nesta unidade.
                </EmptyTitle>
              </EmptyHeader>
            </Empty>
          ) : (
            <ul className="space-y-3">
              {credentials.map((item) => {
                const expired = Date.parse(item.expires_at) <= asOf;
                const state = item.revoked_at
                  ? "Revogada"
                  : expired
                    ? "Expirada"
                    : "Ativa";
                return (
                  <li
                    key={item.id}
                    className="space-y-2 rounded-md border border-border p-3 text-sm"
                  >
                    <p className="flex flex-wrap items-center gap-2">
                      <strong>{item.label}</strong>
                      <Badge
                        variant={
                          state === "Revogada" ? "destructive" : "outline"
                        }
                      >
                        {state}
                      </Badge>
                      <code>{item.id.slice(0, 8)}</code>
                    </p>
                    <p>
                      Validade até {dateTime.format(new Date(item.expires_at))}
                    </p>
                    <p className="break-words text-muted-foreground">
                      {item.scopes.join(" · ")}
                    </p>
                    {!item.revoked_at && !expired && (
                      <Collapsible>
                        <CollapsibleTrigger
                          render={
                            <Button
                              type="button"
                              variant="ghost"
                              className="group h-auto min-h-8 w-full justify-start whitespace-normal text-left"
                            />
                          }
                        >
                          <ChevronDown
                            aria-hidden="true"
                            className="motion-safe:transition-transform group-aria-expanded:rotate-180"
                          />
                          Revogar esta credencial
                        </CollapsibleTrigger>
                        <CollapsibleContent
                          keepMounted
                          className="mt-2 space-y-3"
                        >
                          <RecordForm
                            fields={[]}
                            action={revokeIntegrationCredential.bind(
                              null,
                              unitId,
                              item.id,
                            )}
                            idPrefix={"revoke-" + item.id}
                            submitLabel="Revogar credencial"
                          >
                            <p className="text-sm">
                              As próximas chamadas com esta chave serão
                              recusadas.
                            </p>
                          </RecordForm>
                        </CollapsibleContent>
                      </Collapsible>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </CardContent>
      </Card>
      <Card role="region" aria-labelledby="integration-calls">
        <CardHeader>
          <CardTitle>
            <h2 id="integration-calls">Últimas 50 chamadas registradas</h2>
          </CardTitle>
        </CardHeader>
        <CardContent>
          {calls.length === 0 ? (
            <Empty className="border">
              <EmptyHeader>
                <EmptyTitle>Nenhuma chamada registrada.</EmptyTitle>
              </EmptyHeader>
            </Empty>
          ) : (
            <div className="min-w-0 rounded-md border">
              <Table aria-labelledby="integration-calls">
                <TableHeader>
                  <TableRow>
                    <TableHead scope="col">Data</TableHead>
                    <TableHead scope="col">Credencial</TableHead>
                    <TableHead scope="col">Recurso</TableHead>
                    <TableHead scope="col">HTTP</TableHead>
                    <TableHead scope="col">Registros</TableHead>
                    <TableHead scope="col">Identificador</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {calls.map((call) => (
                    <TableRow key={call.id}>
                      <TableCell>
                        {dateTime.format(new Date(call.requested_at))}
                      </TableCell>
                      <TableCell>
                        {credentialLabels.get(call.credential_id) ??
                          call.credential_id.slice(0, 8)}
                      </TableCell>
                      <TableCell>{integrationLabels[call.resource]}</TableCell>
                      <TableCell>{call.status}</TableCell>
                      <TableCell>{call.records_returned}</TableCell>
                      <TableCell>
                        <code>{call.id}</code>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
    </>
  );
}
