"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { useState } from "react";
import { useForm, type FieldValues, type UseFormSetError } from "react-hook-form";
import { FormError, showApiError, SubmitButton, TextField } from "@/components/shared/form";
import { Button } from "@/components/ui/button";
import {
  login,
  loginWithSso,
  register,
  requestPasswordReset,
  resetPassword,
  type ActionError,
} from "@/features/auth/actions";
import {
  emailSchema,
  guestRegisterSchema,
  loginSchema,
  newPasswordSchema,
  registerSchema,
  type LoginValues,
  type RegisterValues,
} from "@/features/auth/schemas";
import { useHashToken } from "@/features/auth/token-from-hash";
import { ApiError } from "@/lib/errors";
import { safeNext } from "@/lib/org-cookie";

export function showActionError<T extends FieldValues>(
  error: ActionError,
  setError: UseFormSetError<T>,
  fields: readonly string[],
) {
  showApiError(new ApiError(400, error.message, error.code, error.fields), setError, fields);
}

export function browserTimezone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
}

// A full page load, so nothing from an earlier session stays in memory.
function enter(next: string) {
  const target = new URL(safeNext(next), window.location.origin);
  const samePage = target.pathname === window.location.pathname;
  // Going to the same page with only a "#" part does not load it again.
  if (samePage) window.location.reload();
  else window.location.assign(target);
}

export function LoginForm({
  next,
  sso,
  email,
}: {
  next: string;
  sso: boolean;
  /** Set for invitations, which belong to one address. */
  email?: string;
}) {
  const form = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: email ?? "", password: "" },
  });
  const submit = form.handleSubmit(async (values) => {
    const result = await login(values);
    if (result.error) return showActionError(result.error, form.setError, ["email", "password"]);
    enter(next);
    // Keep the button busy until the new page replaces this one.
    await new Promise(() => {});
  });
  return (
    <>
      <form onSubmit={submit} noValidate className="grid gap-4">
        <FormError message={form.formState.errors.root?.message} />
        <TextField
          control={form.control}
          name="email"
          label="Email"
          type="email"
          autoComplete="email"
          readOnly={!!email}
        />
        <TextField
          control={form.control}
          name="password"
          label="Password"
          type="password"
          autoComplete="current-password"
        />
        <SubmitButton pending={form.formState.isSubmitting}>Log in</SubmitButton>
      </form>
      {sso && (
        <form action={loginWithSso.bind(null, safeNext(next))} className="mt-3">
          <Button type="submit" variant="outline" className="w-full">
            Continue with single sign-on
          </Button>
        </form>
      )}
    </>
  );
}

export function RegisterForm({ next = "/overview", email }: { next?: string; email?: string }) {
  const forInvitation = email !== undefined;
  const form = useForm<RegisterValues>({
    resolver: zodResolver(
      (forInvitation ? guestRegisterSchema : registerSchema) as typeof registerSchema,
    ),
    defaultValues: { full_name: "", organization_name: "", email: email ?? "", password: "" },
  });
  const submit = form.handleSubmit(async (values) => {
    const result = await register({
      ...values,
      organization_name: values.organization_name || undefined,
      timezone: browserTimezone(),
    });
    if (result.error) {
      return showActionError(result.error, form.setError, Object.keys(form.getValues()));
    }
    enter(next);
    await new Promise(() => {});
  });
  return (
    <form onSubmit={submit} noValidate className="grid gap-4">
      <FormError message={form.formState.errors.root?.message} />
      <TextField control={form.control} name="full_name" label="Your name" autoComplete="name" />
      {!forInvitation && (
        <TextField
          control={form.control}
          name="organization_name"
          label="Organization"
          autoComplete="organization"
        />
      )}
      <TextField
        control={form.control}
        name="email"
        label={forInvitation ? "Email" : "Work email"}
        type="email"
        autoComplete="email"
        readOnly={forInvitation}
      />
      <TextField
        control={form.control}
        name="password"
        label="Password"
        type="password"
        autoComplete="new-password"
        hint="At least 10 characters."
      />
      <SubmitButton pending={form.formState.isSubmitting}>Create account</SubmitButton>
    </form>
  );
}

export function ForgotPasswordForm() {
  const [sent, setSent] = useState<string>();
  const form = useForm({ resolver: zodResolver(emailSchema), defaultValues: { email: "" } });
  const submit = form.handleSubmit(async (values) => {
    const result = await requestPasswordReset(values);
    if (result.error) return showActionError(result.error, form.setError, ["email"]);
    setSent(result.data.message);
  });
  if (sent) {
    return (
      <p role="status" className="text-sm">
        {sent} The link works for 1 hour.
      </p>
    );
  }
  return (
    <form onSubmit={submit} noValidate className="grid gap-4">
      <FormError message={form.formState.errors.root?.message} />
      <TextField
        control={form.control}
        name="email"
        label="Email"
        type="email"
        autoComplete="email"
      />
      <SubmitButton pending={form.formState.isSubmitting}>Send reset link</SubmitButton>
    </form>
  );
}

export function ResetPasswordForm() {
  const token = useHashToken();
  const [done, setDone] = useState<string>();
  const form = useForm({
    resolver: zodResolver(newPasswordSchema),
    defaultValues: { password: "" },
  });
  const submit = form.handleSubmit(async ({ password }) => {
    const result = await resetPassword({ token: token ?? "", password });
    if (result.error) return showActionError(result.error, form.setError, ["password"]);
    setDone(result.data.message);
  });
  if (done) {
    return (
      <div role="status" className="grid gap-4">
        <p className="text-sm">{done}</p>
        <Button asChild>
          <Link href="/login">Log in</Link>
        </Button>
      </div>
    );
  }
  if (token === null) {
    return (
      <div className="grid gap-4">
        <p className="text-sm">This link is incomplete. Request a new one and open it again.</p>
        <Button asChild variant="outline">
          <Link href="/forgot-password">Request a new link</Link>
        </Button>
      </div>
    );
  }
  return (
    <form onSubmit={submit} noValidate className="grid gap-4">
      <FormError message={form.formState.errors.root?.message} />
      <TextField
        control={form.control}
        name="password"
        label="New password"
        type="password"
        autoComplete="new-password"
        hint="At least 10 characters. Other devices will be logged out."
      />
      <SubmitButton pending={form.formState.isSubmitting}>Save new password</SubmitButton>
    </form>
  );
}
