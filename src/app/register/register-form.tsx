"use client";

import { useActionState } from "react";
import Link from "next/link";
import { registerAction } from "@/app/actions";
import { btn } from "@/components/ui/button";
import { AuthCard, AuthField } from "@/components/auth-card";

export function RegisterForm({ needsCode }: { needsCode: boolean }) {
  const [error, action, pending] = useActionState(registerAction, null);

  return (
    <AuthCard title="פתיחת חשבון" subtitle="ספר מתכונים אישי משלך – המתכונים שלך גלויים רק לך">
      <form action={action} className="space-y-4 text-start">
        <AuthField label="שם" name="name" autoComplete="name" autoFocus maxLength={60} />
        <AuthField label="אימייל" name="email" type="email" autoComplete="email" dir="ltr" />
        <AuthField
          label="סיסמה"
          name="password"
          type="password"
          autoComplete="new-password"
          dir="ltr"
          minLength={8}
          hint="לפחות 8 תווים"
        />
        {needsCode && (
          <AuthField label="קוד הרשמה" name="signupCode" autoComplete="off" hint="את הקוד מקבלים ממי ששלח לך את הקישור" />
        )}
        {error && (
          <p className="rounded-xl bg-rose-light px-4 py-2 text-sm font-semibold text-danger" role="alert">
            {error}
          </p>
        )}
        <button type="submit" className={btn("primary", "lg", "w-full")} disabled={pending}>
          {pending ? "פותחים חשבון…" : "פתיחת חשבון"}
        </button>
      </form>
      <p className="mt-6 text-sm text-ink-soft">
        כבר יש לך חשבון?{" "}
        <Link href="/login" className="font-semibold text-brown hover:underline">
          כניסה
        </Link>
      </p>
    </AuthCard>
  );
}
