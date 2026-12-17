"use client";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useState, type SyntheticEvent } from "react";
import { useRouter } from "next/navigation";
import { Save, UserRound } from "lucide-react";
import { saveProfile } from "@/app/_actions/profile-actions";
import { Button } from "@/components/ui/button";

type Props = {
  completionDestination?: string;
  profile: {
    display_name: string;
    job_title: string;
    company: string;
    email: string;
  } | null;
};

export function ProfileForm({ profile, completionDestination }: Props) {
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
      if (completionDestination) {
        router.replace(completionDestination);
      } else {
        setSuccessMessage("Perfil atualizado.");
      }
      router.refresh();
    }
    setIsSaving(false);
  }

  return (
    <Card className="mx-auto w-full max-w-3xl">
      <CardHeader className="flex items-center gap-3">
        <div className="grid size-10 shrink-0 place-items-center rounded-full bg-accent text-primary">
          <UserRound size={20} aria-hidden="true" />
        </div>
        <div className="min-w-0">
          <CardTitle><h2>{profile?.display_name || "Meu perfil"}</h2></CardTitle>
          {profile?.email && <CardDescription className="break-all">{profile.email}</CardDescription>}
        </div>
      </CardHeader>
      <CardContent>
        <form onSubmit={submit} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field className="gap-2 sm:col-span-2">
              <FieldLabel htmlFor="profile-display-name">Nome completo *</FieldLabel>
              <Input id="profile-display-name" required maxLength={100} autoComplete="name" value={displayName} onChange={(event) => setDisplayName(event.target.value)} />
            </Field>
            <Field className="gap-2">
              <FieldLabel htmlFor="profile-job-title">Cargo *</FieldLabel>
              <Input id="profile-job-title" required maxLength={100} autoComplete="organization-title" value={jobTitle} onChange={(event) => setJobTitle(event.target.value)} />
            </Field>
            <Field className="gap-2">
              <FieldLabel htmlFor="profile-company">Empresa</FieldLabel>
              <Input id="profile-company" value={company} onChange={(event) => setCompany(event.target.value)} />
            </Field>
          </div>
          {errorMessage && <Alert variant="destructive"><AlertDescription>{errorMessage}</AlertDescription></Alert>}
          {successMessage && <Alert role="status"><AlertDescription className="text-success">{successMessage}</AlertDescription></Alert>}
          <Button type="submit" disabled={isSaving}>
            <Save aria-hidden="true" /> {isSaving ? "Salvando…" : "Salvar perfil"}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
