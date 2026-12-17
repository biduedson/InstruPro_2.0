import "server-only";

import { randomUUID } from "node:crypto";
import { z } from "zod";
import { createInvitationAuthClient, invitationConfirmation } from "./workspace-invitation-server";
import { deliverInvitationEmail, readInvitationMailConfig } from "./send-workspace-invitation";

const configSchema = z.object({
  email: z.string().trim().toLowerCase().max(254).pipe(z.email()),
  reissueId: z.uuid().optional(),
});

const reservationSchema = z.object({
  status: z.enum(["send", "already_initialized", "existing_accounts", "configuration_changed", "already_sent", "recent_attempt"]),
  account_id: z.uuid().nullable(),
});

export async function prepareFirstOwner(): Promise<void> {
  if (!process.env.BOOTSTRAP_OWNER_EMAIL?.trim()) return;
  const config = configSchema.safeParse({
    email: process.env.BOOTSTRAP_OWNER_EMAIL,
    reissueId: process.env.BOOTSTRAP_OWNER_REISSUE_ID || undefined,
  });
  if (!config.success) {
    console.warn("[primeira instalação] Confira o e-mail configurado para o primeiro administrador. A ativação não foi iniciada.");
    return;
  }
  const smtp = readInvitationMailConfig();
  if (!smtp) {
    console.warn("[primeira instalação] SMTP ou autenticação administrativa ainda não configurados.");
    return;
  }

  const { email, reissueId } = config.data;
  const admin = createInvitationAuthClient(true);
  const token = randomUUID();
  const reservation = await admin.rpc("prepare_workspace_owner_bootstrap", {
    owner_email: email, activation_token: token,
    request_reissue_id: reissueId ?? null,
  }).single();
  if (reservation.error) throw new Error("Não foi possível reservar a ativação inicial.");

  const setup = reservationSchema.parse(reservation.data);
  if (setup.status !== "send") {
    if (setup.status === "existing_accounts" || setup.status === "configuration_changed") {
      console.warn("[primeira instalação] A ativação automática foi pulada. A conta configurada já existe ou há uma ativação em andamento para outro endereço.");
    }
    return;
  }

  let authFlow: "invite" | "recovery" = "invite";
  let link = await admin.auth.admin.generateLink({ type: "invite", email });
  if (link.error?.code === "email_exists" && setup.account_id) {
    // Recovery is allowed only for the account attached to this earlier bootstrap attempt.
    const account = await admin.auth.admin.getUserById(setup.account_id);
    if (account.error || account.data.user.email?.toLowerCase() !== email) throw new Error("Conta inicial não reconhecida.");
    authFlow = "recovery";
    link = await admin.auth.admin.generateLink({ type: "recovery", email });
  }
  const account = link.data.user?.id;
  const confirmation = invitationConfirmation.safeParse(link.data.properties?.hashed_token).data;
  if (link.error || !account || !confirmation || (setup.account_id && setup.account_id !== account)) {
    throw new Error("Não foi possível gerar a confirmação inicial.");
  }

  const linked = await admin.rpc("attach_workspace_owner_bootstrap_account", {
    activation_token: token, target_account: account, auth_flow: authFlow,
  });
  if (linked.error || !linked.data) throw new Error("Não foi possível vincular a confirmação inicial.");
  await deliverInvitationEmail({ token, email, organization: null, confirmation }, smtp);

  const sent = await admin.rpc("mark_workspace_owner_bootstrap_sent", { activation_token: token });
  if (sent.error || !sent.data) throw new Error("Não foi possível registrar o envio inicial.");
  console.info("[primeira instalação] Ativação enviada ao primeiro administrador.");
}
