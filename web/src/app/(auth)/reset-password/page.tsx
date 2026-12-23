import type { Metadata } from "next";
import { ResetPasswordForm } from "@/features/auth/auth-forms";
import { AuthHeading } from "@/features/auth/auth-heading";

export const metadata: Metadata = { title: "Choose a new password" };

export default function ResetPasswordPage() {
  return (
    <>
      <AuthHeading title="Choose a new password" />
      <ResetPasswordForm />
    </>
  );
}
