import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { LogOut } from "lucide-react";
import { signOut } from "@/app/_actions/sign-out";
import { ProfileForm } from "@/components/shared/profile-form";
import { Button } from "@/components/ui/button";
import { getUserProfile } from "@/lib/profile";
import {
  getProfileReturnPath,
  isProfileComplete,
} from "@/lib/profile-completion-path";

export const metadata: Metadata = { title: "Complete seu perfil | CalibSys" };

type Props = { searchParams: Promise<{ retorno?: string | string[] }> };

export default async function CompleteProfilePage({ searchParams }: Props) {
  const profile = await getUserProfile();
  if (!profile) redirect("/login");

  const { retorno } = await searchParams;
  const destination =
    getProfileReturnPath(retorno) ??
    (profile.role === "admin" ? "/unidades" : "/");
  if (isProfileComplete(profile)) redirect(destination);

  return (
    <main className="mx-auto flex min-h-svh w-full max-w-3xl flex-col justify-center gap-6 px-4 py-10 sm:px-8">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-2">
          <h1 className="text-2xl font-semibold">Complete seu perfil</h1>
          <p className="text-sm text-muted-foreground">
            Informe seu nome e cargo para acessar o CalibSys.
          </p>
        </div>
        <form action={signOut}>
          <Button type="submit" variant="outline">
            <LogOut aria-hidden="true" /> Sair
          </Button>
        </form>
      </header>
      <ProfileForm profile={profile} completionDestination={destination} />
    </main>
  );
}
