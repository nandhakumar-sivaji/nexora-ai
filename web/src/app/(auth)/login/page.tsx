import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ssoEnabled } from "@/auth";
import { LoginForm } from "@/features/auth/auth-forms";
import { AuthHeading, linkClass } from "@/features/auth/auth-heading";
import { safeNext } from "@/lib/org-cookie";
import { getMe } from "@/lib/session";

export const metadata: Metadata = {
  title: "Log in",
  description: "Log in to your Nexora AI workspace.",
  alternates: { canonical: "/login" },
  robots: { index: true, follow: true },
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; expired?: string; error?: string }>;
}) {
  const { next, expired, error } = await searchParams;
  if (await getMe().catch(() => null)) redirect(safeNext(next));
  return (
    <>
      <AuthHeading title="Log in">
        New here?{" "}
        <Link href="/register" className={linkClass}>
          Create an account
        </Link>
      </AuthHeading>
      {(expired || error) && (
        <p role="status" className="bg-muted mb-4 rounded-md px-3 py-2 text-sm">
          {expired
            ? "Your session has ended. Please log in again."
            : "Single sign-on did not work. Try again or use your password."}
        </p>
      )}
      <LoginForm next={safeNext(next)} sso={ssoEnabled} />
      <p className="mt-4 text-sm">
        <Link href="/forgot-password" className={linkClass}>
          Forgot your password?
        </Link>
      </p>
    </>
  );
}
