"use client";

import { useQuery } from "@tanstack/react-query";
import { useState, useTransition } from "react";
import { FormError } from "@/components/shared/form";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { acceptInvitation, logout, previewInvitation } from "@/features/auth/actions";
import { LoginForm, RegisterForm } from "@/features/auth/auth-forms";
import { AuthHeading } from "@/features/auth/auth-heading";
import { useHashToken } from "@/features/auth/token-from-hash";
import { ROLE } from "@/lib/labels";
import { rememberOrganization } from "@/lib/org-cookie";

export function Invitation({ signedInAs }: { signedInAs: string | null }) {
  const token = useHashToken();
  const [mode, setMode] = useState<"register" | "login">("register");
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();
  const preview = useQuery({
    queryKey: ["invitation", token],
    queryFn: () => previewInvitation(token!),
    enabled: !!token,
    staleTime: Infinity,
  });

  if (token === null) {
    return <AuthHeading title="Invitation">This link is incomplete. Open it again.</AuthHeading>;
  }
  if (preview.error) {
    return (
      <AuthHeading title="Invitation">This could not be loaded. Please try again.</AuthHeading>
    );
  }
  if (!preview.data) return <Skeleton className="h-40" aria-label="Loading" />;
  if (preview.data.error) {
    return <AuthHeading title="Invitation">{preview.data.error.message}</AuthHeading>;
  }

  const invitation = preview.data.data;
  const heading = (
    <AuthHeading title={`Join ${invitation.organization_name}`}>
      You were invited as {ROLE[invitation.role].label.toLowerCase()} with {invitation.email}.
    </AuthHeading>
  );

  if (signedInAs && signedInAs !== invitation.email) {
    return (
      <>
        {heading}
        <p className="mb-4 text-sm">
          You are logged in as {signedInAs}. Log out, then open this link again.
        </p>
        <Button className="w-full" disabled={pending} onClick={() => startTransition(logout)}>
          Log out
        </Button>
      </>
    );
  }
  if (signedInAs) {
    return (
      <>
        {heading}
        <div className="grid gap-4">
          <FormError message={error} />
          <Button
            disabled={pending}
            onClick={() =>
              startTransition(async () => {
                const result = await acceptInvitation(token!);
                if (result.error) return setError(result.error.message);
                rememberOrganization(result.data.organization_id);
                window.location.assign("/overview");
              })
            }
          >
            {pending ? "Joining…" : `Join ${invitation.organization_name}`}
          </Button>
        </div>
      </>
    );
  }
  return (
    <>
      {heading}
      {mode === "register" ? (
        <RegisterForm next="/invite" email={invitation.email} />
      ) : (
        <LoginForm next="/invite" sso={false} email={invitation.email} />
      )}
      <Button
        variant="link"
        className="mt-3 px-0"
        onClick={() => setMode(mode === "register" ? "login" : "register")}
      >
        {mode === "register" ? "I already have an account" : "I need an account"}
      </Button>
    </>
  );
}
