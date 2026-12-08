import type { Metadata } from "next";
import { z } from "zod";
import { LoginScreen } from "./_components/login-screen";

const loginQuerySchema = z.object({
  error: z
    .enum(["invalid_credentials", "email_not_confirmed", "signup_error"])
    .optional(),
  message: z.string().optional(),
});

type LoginPageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export const metadata: Metadata = {
  title: "Sign in | InstruPro 2.0",
  description: "Sign in to InstruPro 2.0 with your email and password.",
};

function mapError(error: string | undefined): string | null {
  switch (error) {
    case "invalid_credentials":
      return "Invalid email or password.";
    case "email_not_confirmed":
      return "Please confirm your email address before signing in.";
    case "signup_error":
      return "Could not create account. Try again.";
    default:
      return null;
  }
}

export default async function LoginPage({
  searchParams,
}: LoginPageProps) {
  const query = loginQuerySchema.safeParse(await searchParams);
  const errorMessage = query.success
    ? query.data.error
      ? mapError(query.data.error)
      : query.data.message ?? null
    : "Invalid access link. Please start login again.";

  return <LoginScreen errorMessage={errorMessage} />;
}
