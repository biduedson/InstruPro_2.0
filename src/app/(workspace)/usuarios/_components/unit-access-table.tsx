import { Mail, Pencil, X } from "lucide-react";
import { RecordForm } from "@/components/shared/record-form";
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
import { ROLE_LABELS } from "@/lib/profile";
import { manageUnitAccess } from "../_actions/unit-access-actions";
import { ACCESS_STATUS, type UnitAccessEntry } from "../_lib/unit-access-data";
import { UNIT_ROLES } from "@/lib/workspace-unit-roles";
import { UnitAccessDialog } from "./unit-access-dialog";

type Props = { entries: UnitAccessEntry[]; unitId: string; owner: boolean };

export function UnitAccessTable({ entries, unitId, owner }: Props) {
  if (!entries.length) {
    return (
      <Empty>
        <EmptyHeader>
          <EmptyTitle>Nenhum registro corresponde à consulta.</EmptyTitle>
        </EmptyHeader>
      </Empty>
    );
  }

  const roleOptions = UNIT_ROLES.filter(
    (role) => owner || role !== "admin",
  ).map((role) => ROLE_LABELS[role]);
  return (
    <Table
      className="block md:table"
      aria-label="Usuários e convites da unidade"
    >
      <TableHeader className="hidden md:table-header-group">
        <TableRow>
          <TableHead>Pessoa</TableHead>
          <TableHead>Papel</TableHead>
          <TableHead>Situação</TableHead>
          <TableHead>Ações</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody className="block space-y-3 [&_tr:last-child]:border md:table-row-group md:space-y-0 md:[&_tr:last-child]:border-0">
        {entries.map((entry) => {
          const isMember = entry.entry_kind === "member";
          const active = entry.status === "active";
          const canManage =
            (owner || entry.role !== "admin") &&
            (active || entry.status === "pending");
          const removeLabel = active ? "Remover acesso" : "Cancelar convite";
          const person = entry.name.trim() || entry.email || entry.entry_id;
          return (
            <TableRow
              key={entry.entry_kind + entry.entry_id}
              className="grid grid-cols-2 gap-x-3 gap-y-2 rounded-lg border p-3 md:table-row md:rounded-none md:border-x-0 md:border-t-0 md:p-0"
            >
              <TableCell className="col-span-2 whitespace-normal p-0 md:min-w-48 md:p-2">
                <span className="font-medium break-all">{person}</span>
                {entry.name.trim() && entry.email && (
                  <div className="break-all text-sm text-muted-foreground">
                    {entry.email}
                  </div>
                )}
              </TableCell>
              <TableCell className="p-0 md:p-2">
                <span className="block text-xs text-muted-foreground md:hidden">
                  Papel
                </span>
                {ROLE_LABELS[entry.role]}
              </TableCell>
              <TableCell className="p-0 md:p-2">
                <span className="block text-xs text-muted-foreground md:hidden">
                  Situação
                </span>
                <Badge variant={active ? "secondary" : "outline"}>
                  {ACCESS_STATUS[entry.status]}
                </Badge>
              </TableCell>
              <TableCell className="col-span-2 p-0 empty:hidden md:table-cell md:p-2">
                <div className="flex flex-wrap gap-2 empty:hidden">
                  {!isMember &&
                    (entry.status === "pending" ||
                      entry.status === "expired") &&
                    (owner || entry.role !== "admin") && (
                      <UnitAccessDialog
                        trigger={
                          <>
                            <Mail aria-hidden="true" /> Reenviar convite
                          </>
                        }
                        title="Reenviar convite"
                        description="Um novo link será enviado. O link anterior deixará de funcionar."
                      >
                        <RecordForm
                          idPrefix={"resend-" + entry.entry_id}
                          submitLabel="Enviar novo link"
                          fields={[]}
                          action={manageUnitAccess.bind(null, {
                            command: "resendEmailInvite",
                            unitId,
                            invitationId: entry.entry_id,
                          })}
                        />
                      </UnitAccessDialog>
                    )}
                  {canManage && (
                    <>
                      {isMember && active && (
                        <UnitAccessDialog
                          trigger={
                            <>
                              <Pencil aria-hidden="true" /> Alterar papel
                            </>
                          }
                          title="Alterar papel"
                          description={person}
                        >
                          <RecordForm
                            idPrefix={"edit-" + entry.entry_id}
                            submitLabel="Salvar papel"
                            fields={[
                              {
                                name: "role",
                                label: "Papel",
                                options: roleOptions,
                                value: ROLE_LABELS[entry.role],
                              },
                            ]}
                            action={manageUnitAccess.bind(null, {
                              command: "changeRole",
                              unitId,
                              accountId: entry.entry_id,
                            })}
                          />
                        </UnitAccessDialog>
                      )}
                      <UnitAccessDialog
                        trigger={
                          <>
                            <X aria-hidden="true" /> {removeLabel}
                          </>
                        }
                        title={removeLabel}
                        description={
                          active
                            ? `Confirme a remoção do acesso de ${person} a esta unidade. As atividades já registradas serão preservadas.`
                            : `Confirme o cancelamento do convite de ${person}.`
                        }
                      >
                        <RecordForm
                          idPrefix={"remove-" + entry.entry_id}
                          submitLabel={removeLabel}
                          fields={[]}
                          action={manageUnitAccess.bind(
                            null,
                            isMember
                              ? {
                                  command: "revoke",
                                  unitId,
                                  accountId: entry.entry_id,
                                }
                              : {
                                  command: "cancelEmailInvite",
                                  unitId,
                                  invitationId: entry.entry_id,
                                },
                          )}
                        />
                      </UnitAccessDialog>
                    </>
                  )}
                </div>
              </TableCell>
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
}
