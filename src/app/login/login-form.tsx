"use client";

import { useActionState } from "react";
import Link from "next/link";
import { loginAction } from "@/app/actions";
import { btn } from "@/components/ui/button";
import { AuthCard, AuthField } from "@/components/auth-card";

export function LoginForm({ next }: { next: string }) {
  const [error, action, pending] = useActionState(loginAction, null);

  return (
    <AuthCard title="ספר המתכונים שלי" subtitle="כניסה לחשבון">
      <form action={action} className="space-y-4 text-start">
        <input type="hidden" name="next" value={next} />
        <AuthField label="אימייל" name="email" type="email" autoComplete="email" dir="ltr" autoFocus />
        <AuthField label="סיסמה" name="password" type="password" autoComplete="current-password" dir="ltr" />
        {error && (
          <p className="rounded-xl bg-rose-light px-4 py-2 text-sm font-semibold text-danger" role="alert">
            {error}
          </p>
        )}
        <button type="submit" className={btn("primary", "lg", "w-full")} disabled={pending}>
          {pending ? "נכנסים…" : "כניסה"}
        </button>
      </form>
      <p className="mt-6 text-sm text-ink-soft">
        עוד אין לך חשבון?{" "}
        <Link href="/register" className="font-semibold text-brown hover:underline">
          פתיחת חשבון חדש
        </Link>
      </p>
    </AuthCard>
  );
}
