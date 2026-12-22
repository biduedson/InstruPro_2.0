import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Building2, ShieldCheck } from "lucide-react";
import { z } from "zod";
import {
  getActivationInvitation,
  invitationConfirmation,
  type ActivationInvitation,
} from "@/app/(workspace)/usuarios/_lib/workspace-invitation-server";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { ROLE_LABELS } from "@/lib/profile";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { acceptEmailInvitation } from "./_actions/accept-invitation";
import { AcceptInvitationForm } from "./_components/accept-invitation-form";

export const metadata: Metadata = {
  title: "Aceitar convite | CalibSys",
  referrer: "no-referrer",
  robots: { index: false, follow: false },
};

type Props = {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ confirmacao?: string | string[] }>;
};

export default async function AcceptInvitationPage({
  params,
  searchParams,
}: Props) {
  const [route, query] = await Promise.all([params, searchParams]);
  const token = z.uuid().safeParse(route.token).data;
  const confirmation = invitationConfirmation.safeParse(query.confirmacao).data;
  let invitation: ActivationInvitation | null = null;
  let signedIn = false;
  if (token) {
    try {
      invitation = await getActivationInvitation(token);
      if (invitation?.kind === "owner" && !confirmation) invitation = null;
      if (invitation) {
        const supabase = await createSupabaseServerClient();
        const { data } = await supabase.auth.getUser();
        signedIn = data.user?.email?.toLowerCase() === invitation.email;
      }
    } catch {
      invitation = null;
    }
  }

  return (
    <main className="grid min-h-svh place-items-center bg-muted/35 px-4 py-8">
      <Card className="w-full max-w-lg shadow-sm">
        <CardHeader>
          <div className="mb-3 flex items-center gap-3">
            <Image
              src="/calibsys-emblem.png"
              alt=""
              width={48}
              height={48}
              className="size-12 object-contain"
            />
            <span className="text-xl font-semibold">CalibSys</span>
          </div>
          <CardTitle>
            <h1 className="text-2xl">
              {invitation?.kind === "owner"
                ? "Ative sua conta de administrador"
                : invitation
                  ? "Você recebeu um convite"
                  : "Convite indisponível"}
            </h1>
          </CardTitle>
          <CardDescription>
            {invitation?.kind === "owner"
              ? "Depois de ativar sua conta, você poderá cadastrar a empresa e a primeira unidade."
              : invitation
                ? invitation.organization_name
                : "O link está vencido, foi usado ou cancelado. Peça um novo convite a quem configurou seu acesso."}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          {invitation && token ? (
            <>
              <div className="space-y-2 rounded-lg border border-border bg-muted/35 p-4 text-sm">
                {invitation.kind === "unit" && (
                  <div className="flex items-center gap-2">
                    <Building2 className="size-4" aria-hidden="true" />{" "}
                    {invitation.unit_name}
                  </div>
                )}
                <div className="flex items-center gap-2">
                  <ShieldCheck className="size-4" aria-hidden="true" />{" "}
                  <Badge variant="secondary">
                    {invitation.kind === "owner"
                      ? "Administrador"
                      : ROLE_LABELS[invitation.role]}
                  </Badge>
                </div>
              </div>
              <AcceptInvitationForm
                newAccount={Boolean(confirmation)}
                signedIn={signedIn}
                firstOwner={invitation.kind === "owner"}
                action={acceptEmailInvitation.bind(null, {
                  token,
                  confirmation,
                })}
              />
              {confirmation && invitation.kind === "unit" && (
                <Button
                  variant="link"
                  className="h-auto p-0"
                  render={<Link href={"/convites/" + token} />}
                >
                  Já tenho conta e quero usar minha senha
                </Button>
              )}
            </>
          ) : (
            <Button variant="outline" render={<Link href="/login" />}>
              Ir para o login
            </Button>
          )}
        </CardContent>
      </Card>
    </main>
  );
}
