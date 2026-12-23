import type { Metadata } from "next";
import Link from "next/link";
import { ForgotPasswordForm } from "@/features/auth/auth-forms";
import { AuthHeading, linkClass } from "@/features/auth/auth-heading";

export const metadata: Metadata = { title: "Reset your password" };

export default function ForgotPasswordPage() {
  return (
    <>
      <AuthHeading title="Reset your password">
        We will email you a link to choose a new one.
      </AuthHeading>
      <ForgotPasswordForm />
      <p className="mt-4 text-sm">
        <Link href="/login" className={linkClass}>
          Back to log in
        </Link>
      </p>
    </>
  );
}
