import { Card, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Field, FieldLabel } from "@/components/ui/field";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Empty, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import Link from "next/link";
import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { RecordForm } from "@/components/shared/record-form";
import { attachWorkOrderFile } from "../_actions/work-order-actions";
import type { getWorkOrderRecords } from "../_lib/work-order-data";
import { eventLabels } from "../_lib/work-order-schema";

type Props = {
  id: string;
  unitId: string;
  records: Awaited<ReturnType<typeof getWorkOrderRecords>>;
  canAttach: boolean;
};
const dateTime = new Intl.DateTimeFormat("pt-BR", {
  dateStyle: "short",
  timeStyle: "short",
  timeZone: "America/Sao_Paulo",
});

export function WorkOrderRecords({ id, unitId, records, canAttach }: Props) {
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card className="gap-3 px-4">
        <CardTitle>
          <h2>Anexos</h2>
        </CardTitle>
        {records.files === null ? (
          <Alert variant="destructive">
            <AlertDescription>
              Não foi possível consultar os anexos.
            </AlertDescription>
          </Alert>
        ) : records.files.length === 0 ? (
          <Empty className="border">
            <EmptyHeader>
              <EmptyTitle>Nenhum anexo registrado.</EmptyTitle>
            </EmptyHeader>
          </Empty>
        ) : (
          <ul className="space-y-2">
            {records.files.map((file) => (
              <li
                key={file.id}
                className="flex flex-wrap items-center justify-between gap-2"
              >
                <span className="break-all text-sm">
                  {file.file_name} · {Math.ceil(file.size_bytes / 1024)} KiB
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  render={
                    <a
                      href={"/ordens-servico/" + id + "/anexos/" + file.id}
                      aria-label={"Baixar " + file.file_name}
                    />
                  }
                >
                  <Download aria-hidden="true" /> Baixar
                </Button>
              </li>
            ))}
          </ul>
        )}
        {canAttach && records.files !== null && records.files.length < 10 && (
          <RecordForm
            action={attachWorkOrderFile.bind(null, id)}
            idPrefix="attach"
            fields={[]}
            submitLabel="Anexar arquivo"
          >
            <Field className="gap-2">
              <FieldLabel htmlFor="work-order-attachment">
                PDF, PNG ou JPEG de até 2 MiB
              </FieldLabel>
              <Input
                id="work-order-attachment"
                name="file"
                type="file"
                accept="application/pdf,image/png,image/jpeg"
                required
              />
            </Field>
          </RecordForm>
        )}
      </Card>
      <Card className="gap-3 px-4">
        <CardTitle>
          <h2>Histórico da ordem</h2>
        </CardTitle>
        {records.events === null ? (
          <Alert variant="destructive">
            <AlertDescription>
              Não foi possível consultar o histórico.
            </AlertDescription>
          </Alert>
        ) : (
          <ol className="space-y-3">
            {records.events.map((event) => (
              <li key={event.id} className="border-b border-border pb-2">
                <p className="font-medium">
                  {eventLabels[event.action]} · {event.actor_name}
                </p>
                <time
                  dateTime={event.occurred_at}
                  className="text-sm text-muted-foreground"
                >
                  {dateTime.format(new Date(event.occurred_at))}
                </time>
                {event.note && (
                  <p className="whitespace-pre-wrap break-words text-sm">
                    {event.note}
                  </p>
                )}
                {event.calibration_id && (
                  <Link
                    className="text-sm underline"
                    href={
                      "/certificados?unidade=" +
                      unitId +
                      "&id=" +
                      event.calibration_id
                    }
                  >
                    Certificado da ação
                  </Link>
                )}
              </li>
            ))}
          </ol>
        )}
        {records.events?.length === 100 && (
          <p className="text-sm text-muted-foreground">
            Exibindo os 100 eventos mais recentes.
          </p>
        )}
      </Card>
    </div>
  );
}
