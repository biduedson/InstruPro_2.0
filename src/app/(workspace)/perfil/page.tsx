import type { Metadata } from "next";
import { getUserProfile } from "@/lib/profile";
import { ProfileForm } from "@/components/shared/profile-form";

export const metadata: Metadata = {
  title: "Meu perfil | CalibSys",
  description: "Perfil profissional e dados da empresa.",
};

export default async function PerfilPage() {
  const profile = await getUserProfile();

  return (
    <div className="dashboard-page">
      <div className="dashboard-page-heading">
        <div>
          <p className="dashboard-eyebrow">CALIBSYS</p>
          <h1>Meu perfil</h1>
          <p className="dashboard-subtitle">
            Sua identificação profissional e os dados da sua empresa.
          </p>
        </div>
      </div>
      <ProfileForm profile={profile} />
    </div>
  );
}
