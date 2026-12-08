"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { signInWithEmail } from "../_actions/authenticate";

const loginSchema = z.object({
  email: z.email("Invalid email address."),
  password: z.string().min(6, "Password must have at least 6 characters."),
});

type LoginForm = z.infer<typeof loginSchema>;

type Props = {
  onSwitchToSignUp: () => void;
};

export function EmailPasswordForm({ onSwitchToSignUp }: Props) {
  const router = useRouter();
  const [form, setForm] = useState<LoginForm>({ email: "", password: "" });
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  async function signIn(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsed = loginSchema.safeParse(form);
    if (!parsed.success) {
      setErrorMessage(parsed.error.issues[0]?.message ?? "Invalid data.");
      return;
    }

    setIsLoading(true);
    setErrorMessage(null);

    try {
      const result = await signInWithEmail(parsed.data);
      if (result.status === "error") {
        setErrorMessage(result.message);
        return;
      }

      router.replace("/");
      router.refresh();
    } catch {
      setErrorMessage("Could not sign in. Try again.");
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <form onSubmit={signIn} className="space-y-4">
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
          autoComplete="current-password"
          required
          value={form.password}
          onChange={(event) =>
            setForm((current) => ({ ...current, password: event.target.value }))
          }
          className="w-full rounded-md border border-border px-3 py-2 text-sm focus-visible:ring-2 focus-visible:ring-ring transition-colors"
        />
      </div>

      {errorMessage ? (
        <p className="rounded-md border border-danger/30 bg-danger-soft p-3 text-sm text-danger" role="alert">
          {errorMessage}
        </p>
      ) : null}

      <Button type="submit" disabled={isLoading} className="w-full">
        {isLoading ? "Signing in..." : "Sign in"}
      </Button>

      <p className="text-center text-xs text-muted-foreground">
        Don&apos;t have an account?{" "}
        <button
          type="button"
          onClick={onSwitchToSignUp}
          className="text-sm font-medium text-primary underline-offset-4 hover:underline"
        >
          Create an account
        </button>
      </p>
    </form>
  );
}
