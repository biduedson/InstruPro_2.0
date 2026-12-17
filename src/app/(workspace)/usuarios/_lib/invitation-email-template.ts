import "server-only";

const ESCAPES: Record<string, string> = {
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
};

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => ESCAPES[character]);
}

type InvitationEmail = {
  organization: string | null;
  url: string;
  logoUrl: string;
  newAccount: boolean;
};

export function renderInvitationEmail({ organization, url, logoUrl, newAccount }: InvitationEmail) {
  const org = organization === null ? null : escapeHtml(organization);
  const safeUrl = escapeHtml(url);
  const instructions = newAccount
    ? "Abra o convite para escolher sua senha e acessar o CalibSys."
    : "Abra o convite e entre com a conta que você já usa no CalibSys.";
  const button = organization === null ? "Ativar minha conta" : "Aceitar convite";
  const title = organization === null ? "Ative sua conta de administrador" : "Você recebeu um convite";
  const welcome = org === null
    ? `Sua conta foi preparada para administrar o CalibSys. Depois de ativá-la, você poderá cadastrar a empresa e a primeira unidade.`
    : `A equipe de <strong>${org}</strong> convidou você para usar o CalibSys.`;
  const contact = organization === null ? "a quem configurou o CalibSys" : "ao administrador da unidade";
  return {
    subject: "CalibSys | " + title,
    text: [
      organization === null ? title + "." : `${title}. Empresa: ${organization}.`,
      instructions,
      `${button}: ${url}`,
      `O link pode ser aceito uma vez e tem validade de até 24 horas. Se vencer, peça um novo convite ${contact}.`,
    ].join("\n\n"),
    html: `<!doctype html>
<html lang="pt-BR">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Convite · CalibSys</title></head>
<body style="margin:0;background:#eef4fa;color:#132c44;font:16px Arial,sans-serif">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#eef4fa"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:570px;background:white;border:1px solid #dbe6f0;border-radius:18px">
<tr><td style="background:#102740;padding:24px 30px;color:white;border-radius:17px 17px 0 0">
<table role="presentation" cellspacing="0" cellpadding="0"><tr>
<td style="padding-right:12px"><img src="${escapeHtml(logoUrl)}" width="48" height="48" alt="" style="display:block;border:0;background:#fff;border-radius:12px"></td>
<td style="color:#fff;font-size:24px;font-weight:bold">CalibSys</td>
</tr></table></td></tr>
<tr><td style="padding:32px 30px">
<h1 style="font-size:26px;line-height:1.25;margin:0 0 14px">${title}</h1>
<p style="line-height:1.55;margin:0 0 20px">${welcome}</p>
<p style="line-height:1.55;margin:20px 0">${instructions}</p>
<table role="presentation" cellspacing="0" cellpadding="0"><tr><td bgcolor="#095ab4" style="border-radius:8px">
<a href="${safeUrl}" style="display:inline-block;color:white;font-weight:bold;text-decoration:none;padding:14px 24px;border:1px solid #095ab4;border-radius:8px">${button}</a>
</td></tr></table>
<p style="font-size:13px;color:#41576b;line-height:1.5;margin:22px 0 8px">Se o botão não abrir, copie este endereço para o navegador:</p>
<p style="font-size:12px;line-height:1.5;overflow-wrap:anywhere;word-break:break-all;margin:0"><a href="${safeUrl}" style="color:#095ab4">${safeUrl}</a></p>
</td></tr>
<tr><td style="padding:18px 30px;border-top:1px solid #dbe6f0;color:#41576b;font-size:13px;line-height:1.5">
O link pode ser aceito uma vez e tem validade de até 24 horas. Se vencer, peça um novo convite ${contact}.
</td></tr></table></td></tr></table>
</body></html>`,
  };
}
