import { z } from "zod";

const completeCertificatePrefix = "/certificado-completo/";
const verificationCode = z.uuidv4();

export function completeCertificatePath(code: string): string {
  return completeCertificatePrefix + code;
}

export function getCompleteCertificateReturnPath(value: unknown): string | null {
  if (typeof value !== "string" || !value.startsWith(completeCertificatePrefix)) return null;
  const code = verificationCode.safeParse(value.slice(completeCertificatePrefix.length));
  return code.success ? completeCertificatePath(code.data) : null;
}
