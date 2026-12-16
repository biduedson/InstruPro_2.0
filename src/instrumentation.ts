export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs" || process.env.BOOTSTRAP_OWNER_RUN_ON_START !== "true") return;
  try {
    const { prepareFirstOwner } = await import("@/app/(workspace)/usuarios/_lib/prepare-first-owner");
    await prepareFirstOwner();
  } catch {
    console.error("[primeira instalação] Não foi possível preparar a ativação do responsável. Confira a configuração e os serviços de autenticação e e-mail.");
  }
}
