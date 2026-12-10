"use client";

import { useState, type SyntheticEvent } from "react";
import { useRouter } from "next/navigation";
import { Save, UserRound } from "lucide-react";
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
    <section className="profile-panel">
      <div className="profile-identity">
        <div className="profile-avatar">
          <UserRound size={20} aria-hidden="true" />
        </div>
        <div>
          <strong>{profile?.display_name || "Meu perfil"}</strong>
          {profile?.email && <p>{profile.email}</p>}
        </div>
      </div>
      <form onSubmit={submit} className="profile-form">
        <div className="profile-fields">
          <div className="profile-field profile-field-wide">
            <label htmlFor="profile-display-name">Nome completo *</label>
            <input id="profile-display-name" required value={displayName} onChange={(event) => setDisplayName(event.target.value)} />
          </div>
          <div className="profile-field">
            <label htmlFor="profile-job-title">Cargo</label>
            <input id="profile-job-title" value={jobTitle} onChange={(event) => setJobTitle(event.target.value)} />
          </div>
          <div className="profile-field">
            <label htmlFor="profile-company">Empresa</label>
            <input id="profile-company" value={company} onChange={(event) => setCompany(event.target.value)} />
          </div>
        </div>
        {errorMessage && <p className="profile-message profile-error" role="alert">{errorMessage}</p>}
        {successMessage && <p className="profile-message profile-success" role="status">{successMessage}</p>}
        <Button type="submit" disabled={isSaving} className="profile-save-button">
          <Save aria-hidden="true" />
          {isSaving ? "Salvando…" : "Salvar perfil"}
        </Button>
      </form>
    </section>
  );
}
