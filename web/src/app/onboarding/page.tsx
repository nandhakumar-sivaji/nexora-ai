import type { Metadata } from "next";
import AuthLayout from "@/app/(auth)/layout";
import { Button } from "@/components/ui/button";
import { logout } from "@/features/auth/actions";
import { AuthHeading } from "@/features/auth/auth-heading";
import { OrganizationForm } from "@/features/auth/organization-form";
import { requireMe } from "@/lib/session";

export const metadata: Metadata = { title: "Create an organization" };

export default async function OnboardingPage() {
  const { user } = await requireMe();
  return (
    <AuthLayout>
      <AuthHeading title="Create an organization">
        Logged in as {user.email}. If a colleague invited you, open the link they sent instead.
      </AuthHeading>
      <OrganizationForm />
      <form action={logout} className="mt-3">
        <Button type="submit" variant="link" className="px-0">
          Log out
        </Button>
      </form>
    </AuthLayout>
  );
}
