"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { verifyEmail } from "@/features/auth/actions";
import { useHashToken } from "@/features/auth/token-from-hash";

/** A button instead of an automatic request, so mail scanners cannot use up the link. */
export function VerifyEmail() {
  const token = useHashToken();
  const [pending, startTransition] = useTransition();
  const [result, setResult] = useState<{ ok: boolean; message: string }>();
  if (result) {
    return (
      <div role="status" className="grid gap-4">
        <p className="text-sm">{result.message}</p>
        <Button asChild>
          <Link href="/overview">Go to your workspace</Link>
        </Button>
      </div>
    );
  }
  if (token === null) {
    return <p className="text-sm">This link is incomplete. Open the newest email from us again.</p>;
  }
  return (
    <Button
      className="w-full"
      disabled={!token || pending}
      onClick={() =>
        startTransition(async () => {
          const response = await verifyEmail(token ?? "");
          setResult(
            response.error
              ? { ok: false, message: response.error.message }
              : { ok: true, message: response.data.message },
          );
        })
      }
    >
      {pending ? "Confirming…" : "Confirm my email"}
    </Button>
  );
}
