import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Building2 } from "lucide-react";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { getUserProfile, isWorkspaceReadOnly } from "@/lib/profile";
import { getInstrumentScopes } from "../instrumentos/_lib/instrument-scopes";
import { getAuditReadyCertificates } from "./_lib/certificate-access-data";
import { CertificateVerificationControls } from "./_components/certificate-verification-controls";
import { getCertificateVerificationLink } from "./_lib/certificate-verification-link";
import { CertificateRevisions } from "./_components/certificate-revisions";
import { CertificatesView } from "./_components/certificates-view";

export const metadata: Metadata = {
  title: "Certificados | CalibSys",
  description: "Certificados de calibração com rastreabilidade e resultados.",
};

type Props = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};
const revisionParam = z
  .string()
  .regex(/^(0|[1-9][0-9]{0,8})$/)
  .transform(Number)
  .optional();

export default async function CertificadosPage({ searchParams }: Props) {
  const [params, scopes] = await Promise.all([
    searchParams,
    getInstrumentScopes(),
  ]);
  const unit = z.uuid().optional().safeParse(params.unidade);
  const revision = revisionParam.safeParse(params.revisao);
  if (!unit.success || !revision.success) notFound();
  const workspaceUnitId = unit.data;
  const scope = scopes?.find((item) => item.id === workspaceUnitId);
  if (workspaceUnitId && !scope) notFound();
  const id = z.uuid().safeParse(params.id);
  const filters = {
    q: z.string().trim().max(120).catch("").parse(params.q),
    resultado: z.string().trim().max(60).catch("").parse(params.resultado),
    ano: z.string().regex(/^\d{4}$/).catch("").parse(params.ano),
  };
  const { choices, selected, errorMessage, signature, revisions } =
    await getAuditReadyCertificates(
      workspaceUnitId,
      id.success ? id.data : undefined,
      revision.data,
    );
  const profile = selected && !workspaceUnitId ? await getUserProfile() : null;
  const canSign = workspaceUnitId
    ? !!scope?.canManage || scope?.reviewRole === "approver"
    : !!profile && !isWorkspaceReadOnly(profile.role);
  const verification =
    selected && signature
      ? await getCertificateVerificationLink(selected.id, signature.revision)
      : null;
  const substituted =
    signature !== null && signature.revision < (revisions[0] ?? 0);
  const unitNav = scopes?.length ? (
    <nav
      className="flex flex-wrap gap-2 no-print"
      aria-label="Inventário de certificados"
    >
      {scopes.map((item) => (
        <Button
          key={item.id}
          nativeButton={false} role="link"
          className="h-auto min-h-11 max-w-full whitespace-normal text-left wrap-anywhere"
          variant={item.id === scope?.id ? "secondary" : "outline"}
          render={
            <Link
              href={"/certificados?unidade=" + item.id}
              aria-current={item.id === scope?.id ? "page" : undefined}
            />
          }
        >
          <Building2 aria-hidden="true" /> {item.company} · {item.name}
        </Button>
      ))}
    </nav>
  ) : null;

  return (
    <CertificatesView
      workspaceUnitId={workspaceUnitId}
      certificates={choices}
      filters={filters}
      certificate={selected}
      selectedId={id.success ? id.data : ""}
      errorMessage={errorMessage}
      signature={signature}
      scopeNavigation={unitNav}
      verificationLink={verification?.link ?? null}
      substituted={substituted}
      verificationControls={
        selected &&
        signature &&
        verification && (
          <CertificateVerificationControls
            key={selected.id + "-" + signature.revision}
            id={selected.id}
            unitId={workspaceUnitId}
            revision={signature.revision}
            canManage={canSign}
            link={verification.link}
            failed={verification.failed}
          />
        )
      }
      revisionControls={
        selected && (
          <CertificateRevisions
            id={selected.id}
            unitId={workspaceUnitId}
            activeRevision={signature?.revision ?? 0}
            revisions={revisions}
            note={signature?.note ?? ""}
            canSign={canSign}
          />
        )
      }
    />
  );
}
