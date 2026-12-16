import { PAPEIS_DA_UNIDADE, type UNIT_ROLES } from "@/lib/workspace-unit-roles";

export const DESCRICOES_DOS_PAPEIS: Record<(typeof UNIT_ROLES)[number], string> = {
  [PAPEIS_DA_UNIDADE.administrador]: "Gerencia usuários e convites da unidade e configura as regras de calibração. A nomeação de administradores é reservada ao responsável pela empresa.",
  [PAPEIS_DA_UNIDADE.tecnico]: "Cadastra e atualiza instrumentos, registra medições e executa calibrações e ordens de serviço.",
  [PAPEIS_DA_UNIDADE.revisor]: "Confere calibrações pendentes de revisão. Pode encaminhar o resultado para aprovação ou rejeitá-lo com o motivo.",
  [PAPEIS_DA_UNIDADE.aprovador]: "Decide se uma calibração revisada será liberada ou rejeitada. Pode emitir revisões de certificados da unidade.",
  [PAPEIS_DA_UNIDADE.auditor]: "Consulta os registros autorizados e a trilha de auditoria da unidade.",
  [PAPEIS_DA_UNIDADE.leitura]: "Consulta os registros disponibilizados à unidade, como instrumentos e certificados.",
};
