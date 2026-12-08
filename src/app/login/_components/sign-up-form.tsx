"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { signUpWithEmail } from "../_actions/authenticate";

const signUpSchema = z.object({
  email: z.email("Invalid email address."),
  password: z.string().min(6, "Password must have at least 6 characters."),
  confirmPassword: z.string(),
});

type SignUpForm = z.infer<typeof signUpSchema>;

type Props = {
  onSwitchToSignIn: () => void;
};

export function SignUpForm({ onSwitchToSignIn }: Props) {
  const router = useRouter();
  const [form, setForm] = useState<SignUpForm>({
    email: "",
    password: "",
    confirmPassword: "",
  });
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  async function signUp(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsed = signUpSchema.safeParse(form);
    if (!parsed.success) {
      setErrorMessage(parsed.error.issues[0]?.message ?? "Invalid data.");
      return;
    }
    if (parsed.data.password !== parsed.data.confirmPassword) {
      setErrorMessage("Passwords do not match.");
      return;
    }

    setIsLoading(true);
    setErrorMessage(null);
    setSuccessMessage(null);

    try {
      const result = await signUpWithEmail({
        email: parsed.data.email,
        password: parsed.data.password,
      });
      if (result.status === "error") {
        setErrorMessage(result.message);
      } else if (result.authenticated) {
        router.replace("/");
        router.refresh();
      } else if (result.message) {
        setSuccessMessage(result.message);
      } else {
        onSwitchToSignIn();
      }
    } catch {
      setErrorMessage("Could not create account. Try again.");
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <form onSubmit={signUp} className="space-y-4">
      <div className="space-y-2">
        <label htmlFor="email" className="text-xs font-medium text-foreground">
          Email address
        </label>
        <input
          id="email"
          type="email"
          autoComplete="email"
          required
          value={form.email}
          onChange={(event) =>
            setForm((current) => ({ ...current, email: event.target.value }))
          }
          className="w-full rounded-md border border-border px-3 py-2 text-sm focus-visible:ring-2 focus-visible:ring-ring transition-colors"
        />
      </div>

      <div className="space-y-2">
        <label htmlFor="password" className="text-xs font-medium text-foreground">
          Password
        </label>
        <input
          id="password"
          type="password"
          autoComplete="new-password"
          required
          value={form.password}
          onChange={(event) =>
            setForm((current) => ({ ...current, password: event.target.value }))
          }
          className="w-full rounded-md border border-border px-3 py-2 text-sm focus-visible:ring-2 focus-visible:ring-ring transition-colors"
        />
      </div>

      <div className="space-y-2">
        <label
          htmlFor="confirmPassword"
          className="text-xs font-medium text-foreground"
        >
          Confirm password
        </label>
        <input
          id="confirmPassword"
          type="password"
          autoComplete="new-password"
          required
          value={form.confirmPassword}
          onChange={(event) =>
            setForm((current) => ({
              ...current,
              confirmPassword: event.target.value,
            }))
          }
          className="w-full rounded-md border border-border px-3 py-2 text-sm focus-visible:ring-2 focus-visible:ring-ring transition-colors"
        />
      </div>

      {errorMessage ? (
        <p className="rounded-md border border-danger/30 bg-danger-soft p-3 text-sm text-danger" role="alert">
          {errorMessage}
        </p>
      ) : null}

      {successMessage ? (
        <p className="rounded-md border border-success/30 bg-success-soft p-3 text-sm text-success" role="status">
          {successMessage}
        </p>
      ) : null}

      <Button type="submit" disabled={isLoading} className="w-full">
        {isLoading ? "Creating account..." : "Create account"}
      </Button>

      <p className="text-center text-xs text-muted-foreground">
        Already have an account?{" "}
        <button
          type="button"
          onClick={onSwitchToSignIn}
          className="text-sm font-medium text-primary underline-offset-4 hover:underline"
        >
          Sign in
        </button>
      </p>
    </form>
  );
}
