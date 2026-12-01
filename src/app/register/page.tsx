import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getViewer } from "@/lib/auth/session";
import { AccountService } from "@/lib/services/accounts";
import { RegisterForm } from "./register-form";

export const metadata: Metadata = { title: "פתיחת חשבון" };

export default async function RegisterPage() {
  if (await getViewer()) redirect("/");
  return <RegisterForm needsCode={AccountService.signupCodeRequired()} />;
}
