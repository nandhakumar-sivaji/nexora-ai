import type { Metadata } from "next";
import { AuthHeading } from "@/features/auth/auth-heading";
import { VerifyEmail } from "@/features/auth/verify-email";

export const metadata: Metadata = { title: "Confirm your email" };

export default function VerifyEmailPage() {
  return (
    <>
      <AuthHeading title="Confirm your email">One click and you are done.</AuthHeading>
      <VerifyEmail />
    </>
  );
}
