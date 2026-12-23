import type { Metadata } from "next";
import Link from "next/link";
import { RegisterForm } from "@/features/auth/auth-forms";
import { AuthHeading, linkClass } from "@/features/auth/auth-heading";

export const metadata: Metadata = {
  title: "Create an account",
  description: "Create a Nexora AI workspace for your team and add your first customer.",
  alternates: { canonical: "/register" },
  robots: { index: true, follow: true },
};

export default function RegisterPage() {
  return (
    <>
      <AuthHeading title="Create your workspace">
        Already have an account?{" "}
        <Link href="/login" className={linkClass}>
          Log in
        </Link>
      </AuthHeading>
      <RegisterForm />
    </>
  );
}
