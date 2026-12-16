import "server-only";

import nodemailer from "nodemailer";
import { z } from "zod";
import { getPublicSupabaseEnvironment } from "@/lib/env";
import { renderInvitationEmail } from "./invitation-email-template";
import { createInvitationAuthClient, getWorkspaceInvitation, invitationConfirmation } from "./workspace-invitation-server";

const smtpSchema = z.object({
  host: z.string().trim().min(1),
  port: z.coerce.number().int().min(1).max(65535),
  user: z.string().min(1),
  password: z.string().min(1),
  sender: z.email(),
});

export function readInvitationMailConfig() {
  const smtp = smtpSchema.safeParse({
    host: process.env.GOTRUE_SMTP_HOST,
    port: process.env.GOTRUE_SMTP_PORT ?? "587",
    user: process.env.GOTRUE_SMTP_USER,
    password: process.env.GOTRUE_SMTP_PASS,
    sender: process.env.GOTRUE_SMTP_ADMIN_EMAIL,
  });
  return smtp.success && process.env.SERVICE_ROLE_KEY ? smtp.data : null;
}

export async function sendWorkspaceInvitation(token: string, smtp: NonNullable<ReturnType<typeof readInvitationMailConfig>>): Promise<void> {
  const invitation = await getWorkspaceInvitation(token);
  if (!invitation) throw new Error("Convite indisponível.");

  const auth = createInvitationAuthClient(true);
  const { data, error } = await auth.auth.admin.generateLink({ type: "invite", email: invitation.email });
  if (error && error.code !== "email_exists") throw new Error("Não foi possível preparar a autenticação do convite.");
  const confirmation = error ? undefined : invitationConfirmation.safeParse(data.properties?.hashed_token).data;
  if (!error && !confirmation) throw new Error("O convite de autenticação não foi gerado.");

  await deliverInvitationEmail({ token, email: invitation.email, organization: invitation.organization_name, confirmation }, smtp);
}

type Delivery = { token: string; email: string; organization: string; confirmation?: string; firstOwner?: boolean };

export async function deliverInvitationEmail(
  { token, email, organization, confirmation, firstOwner }: Delivery,
  smtp: NonNullable<ReturnType<typeof readInvitationMailConfig>>,
): Promise<void> {
  const site = getPublicSupabaseEnvironment().NEXT_PUBLIC_SITE_URL;
  const link = new URL("/convites/" + token, site);
  if (confirmation) link.searchParams.set("confirmacao", confirmation);
  const content = renderInvitationEmail({
    organization,
    url: link.toString(),
    logoUrl: new URL("/calibsys-emblem.png", site).toString(),
    newAccount: Boolean(confirmation),
    firstOwner,
  });

  const transport = nodemailer.createTransport({
    host: smtp.host,
    port: smtp.port,
    secure: smtp.port === 465,
    requireTLS: smtp.port !== 465,
    auth: { user: smtp.user, pass: smtp.password },
    connectionTimeout: 8000,
    greetingTimeout: 8000,
    socketTimeout: 12000,
  });
  const result = await transport.sendMail({
    from: { name: "CalibSys", address: smtp.sender },
    to: email,
    ...content,
  });
  if (!result.accepted.length) throw new Error("O servidor de e-mail não aceitou a mensagem.");
}
