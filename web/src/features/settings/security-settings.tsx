"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import type { z } from "zod";
import { FormError, showApiError, SubmitButton, TextField } from "@/components/shared/form";
import { Panel } from "@/components/shared/page";
import { QueryBoundary } from "@/components/shared/states";
import { Button } from "@/components/ui/button";
import { changePasswordSchema } from "@/features/auth/schemas";
import { describeDevice } from "@/features/settings/device";
import { formatDate, timeAgo } from "@/lib/format";
import { useApiMutation, useApiQuery } from "@/services/queries";
import type { LoginSession } from "@/types/api";

export function SecuritySettings() {
  return (
    <div className="grid gap-6">
      <ChangePassword />
      <Sessions />
    </div>
  );
}

type Values = z.infer<typeof changePasswordSchema>;

function ChangePassword() {
  const form = useForm<Values>({
    resolver: zodResolver(changePasswordSchema),
    defaultValues: { current_password: "", new_password: "" },
  });
  const save = useApiMutation<Values>((api, values) => api.post("/auth/change-password", values), {
    success: "Password changed. Other devices were logged out.",
    silent: true,
    onSuccess: () => form.reset(),
  });
  const submit = form.handleSubmit((values) =>
    save.mutate(values, {
      onError: (error) => showApiError(error, form.setError, ["current_password", "new_password"]),
    }),
  );
  return (
    <Panel title="Change password">
      <form onSubmit={submit} noValidate className="grid gap-4 p-4">
        <FormError message={form.formState.errors.root?.message} />
        <TextField
          control={form.control}
          name="current_password"
          label="Current password"
          type="password"
          autoComplete="current-password"
        />
        <TextField
          control={form.control}
          name="new_password"
          label="New password"
          hint="At least 10 characters. This signs out your other devices."
          type="password"
          autoComplete="new-password"
        />
        <div>
          <SubmitButton pending={save.isPending}>Change password</SubmitButton>
        </div>
      </form>
    </Panel>
  );
}

function Sessions() {
  const query = useApiQuery<LoginSession[]>("/auth/sessions");
  const revoke = useApiMutation<string>((api, id) => api.delete(`/auth/sessions/${id}`), {
    success: "Device logged out",
  });
  return (
    <Panel title="Logged-in devices">
      <QueryBoundary query={query} rows={2}>
        {(sessions) => (
          <ul className="divide-y">
            {sessions.map((session) => (
              <li key={session.id} className="flex items-center gap-4 px-4 py-3 text-sm">
                <div className="min-w-0 flex-1">
                  <p className="font-medium">{describeDevice(session.user_agent)}</p>
                  <p className="text-muted-foreground text-xs">
                    Logged in {formatDate(session.created_at)}, last used{" "}
                    {timeAgo(session.last_used_at)}
                  </p>
                </div>
                {session.is_current ? (
                  <span className="text-muted-foreground text-xs">This device</span>
                ) : (
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={revoke.isPending}
                    onClick={() => revoke.mutate(session.id)}
                  >
                    Log out
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
      </QueryBoundary>
    </Panel>
  );
}
