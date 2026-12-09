"use client";

import { useState, type SyntheticEvent } from "react";
import { useRouter } from "next/navigation";
import { saveProfile } from "@/app/_actions/profile-actions";
import { Button } from "@/components/ui/button";

type Props = {
  profile: {
    display_name: string;
    job_title: string;
    company: string;
    email: string;
  } | null;
};

export function ProfileForm({ profile }: Props) {
  const router = useRouter();
  const [displayName, setDisplayName] = useState(profile?.display_name ?? "");
  const [jobTitle, setJobTitle] = useState(profile?.job_title ?? "");
  const [company, setCompany] = useState(profile?.company ?? "");
  const [isSaving, setIsSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  async function submit(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    setIsSaving(true);
    setErrorMessage(null);
    setSuccessMessage(null);
    const result = await saveProfile({ display_name: displayName, job_title: jobTitle, company });
    if (result.status === "error") {
      setErrorMessage(result.message);
    } else {
      setSuccessMessage("Perfil atualizado.");
      router.refresh();
    }
    setIsSaving(false);
  }

  return (
    <section className="dashboard-panel">
      <div className="dashboard-panel-head">
        <div>
          <h2>Dados do perfil</h2>
          <p>Identificação profissional e empresa.</p>
        </div>
      </div>
      {profile?.email && <p className="pt-4 text-sm text-muted-foreground">Conta: {profile.email}</p>}
      <form onSubmit={submit} className="space-y-4 pt-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label htmlFor="profile-display-name" className="text-xs font-medium text-muted-foreground">Nome completo *</label>
            <input id="profile-display-name" required value={displayName} onChange={(event) => setDisplayName(event.target.value)} className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm focus-visible:ring-2 focus-visible:ring-ring" />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="profile-job-title" className="text-xs font-medium text-muted-foreground">Cargo</label>
            <input id="profile-job-title" value={jobTitle} onChange={(event) => setJobTitle(event.target.value)} className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm focus-visible:ring-2 focus-visible:ring-ring" />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="profile-company" className="text-xs font-medium text-muted-foreground">Empresa</label>
            <input id="profile-company" value={company} onChange={(event) => setCompany(event.target.value)} className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm focus-visible:ring-2 focus-visible:ring-ring" />
          </div>
        </div>
        {errorMessage && <p className="rounded-md border border-danger/30 bg-danger-soft p-3 text-sm text-danger" role="alert">{errorMessage}</p>}
        {successMessage && <p className="rounded-md border border-success/30 bg-success-soft p-3 text-sm text-success" role="status">{successMessage}</p>}
        <Button type="submit" disabled={isSaving}>{isSaving ? "Salvando…" : "Salvar perfil"}</Button>
      </form>
    </section>
  );
}
