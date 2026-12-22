import { BookOpen, ChevronDown, ShieldCheck } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { ROLE_LABELS } from "@/lib/profile";
import { UNIT_ROLES } from "@/lib/workspace-unit-roles";
import { DESCRICOES_DOS_PAPEIS } from "../_lib/unit-role-descriptions";

type Props = { owner: boolean };

export function UnitAccessPrivileges({ owner }: Props) {
  return (
    <Card aria-labelledby="current-access-title">
      <CardHeader>
        <div className="flex flex-wrap items-center gap-2">
          <ShieldCheck className="size-5 text-primary" aria-hidden="true" />
          <CardTitle>
            <h2 id="current-access-title">Seu acesso</h2>
          </CardTitle>
          <Badge variant="secondary">
            {owner ? "Responsável pela empresa" : "Administrador da unidade"}
          </Badge>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid gap-3 md:grid-cols-2">
          <div className="rounded-lg border border-border bg-muted/30 p-3">
            <h3 className="text-sm font-semibold">Você pode</h3>
            <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
              {owner
                ? "Gerenciar usuários e convites nas unidades da sua empresa, atribuir papéis, nomear administradores e remover acessos."
                : "Convidar pessoas, atribuir papéis operacionais, cancelar convites e remover acessos operacionais nesta unidade."}
            </p>
          </div>
          <div className="rounded-lg border border-border bg-muted/30 p-3">
            <h3 className="text-sm font-semibold">Limites da função</h3>
            <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
              {owner
                ? "Cada acesso precisa ser atribuído à unidade correspondente. Etapas formais de revisão e aprovação exigem os papéis próprios da calibração."
                : "Nomear ou remover administradores é função do responsável pela empresa. Em outra unidade, você precisa de um vínculo administrativo próprio."}
            </p>
          </div>
        </div>
        <Collapsible>
          <CollapsibleTrigger
            render={
              <Button
                type="button"
                variant="outline"
                className="group h-auto min-h-9 w-full justify-start whitespace-normal text-left"
              />
            }
          >
            <BookOpen aria-hidden="true" /> Guia de privilégios
            <ChevronDown
              className="ml-auto transition-transform group-aria-expanded:rotate-180 motion-reduce:transition-none"
              aria-hidden="true"
            />
          </CollapsibleTrigger>
          <CollapsibleContent>
            <dl className="mt-3 grid gap-3 lg:grid-cols-2">
              <div className="rounded-lg border border-border p-3">
                <dt className="text-sm font-semibold">
                  Responsável pela empresa
                </dt>
                <dd className="mt-1 text-sm leading-relaxed text-muted-foreground">
                  Administra as unidades da empresa e decide quem pode ser
                  administrador de unidade.
                </dd>
              </div>
              {UNIT_ROLES.map((role) => (
                <div key={role} className="rounded-lg border border-border p-3">
                  <dt className="text-sm font-semibold">{ROLE_LABELS[role]}</dt>
                  <dd className="mt-1 text-sm leading-relaxed text-muted-foreground">
                    {DESCRICOES_DOS_PAPEIS[role]}
                  </dd>
                </div>
              ))}
            </dl>
          </CollapsibleContent>
        </Collapsible>
      </CardContent>
    </Card>
  );
}
