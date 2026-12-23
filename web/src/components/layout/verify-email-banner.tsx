"use client";

import { useWorkspace } from "@/components/layout/workspace";
import { Button } from "@/components/ui/button";
import { useApiMutation } from "@/services/queries";

export function VerifyEmailBanner() {
  const { user } = useWorkspace();
  const resend = useApiMutation((api) => api.post("/auth/resend-verification"), {
    success: "We sent you a new confirmation link.",
  });
  if (user.email_verified_at) return null;
  return (
    <section
      aria-label="Email confirmation"
      className="bg-accent text-accent-foreground flex flex-wrap items-center gap-x-3 border-b px-4 py-1.5 text-sm sm:px-6"
    >
      <p>Confirm {user.email} with the link we emailed you.</p>
      <Button
        variant="link"
        size="sm"
        className="h-auto px-0"
        disabled={resend.isPending || resend.isSuccess}
        onClick={() => resend.mutate()}
      >
        {resend.isSuccess ? "Sent" : "Send it again"}
      </Button>
    </section>
  );
}
