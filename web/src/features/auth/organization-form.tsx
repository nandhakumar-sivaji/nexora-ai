"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { FormError, SubmitButton, TextField } from "@/components/shared/form";
import { createOrganization } from "@/features/auth/actions";
import { browserTimezone, showActionError } from "@/features/auth/auth-forms";
import { organizationSchema } from "@/features/auth/schemas";
import { rememberOrganization } from "@/lib/org-cookie";

export function OrganizationForm() {
  const form = useForm({ resolver: zodResolver(organizationSchema), defaultValues: { name: "" } });
  const submit = form.handleSubmit(async ({ name }) => {
    const result = await createOrganization({ name, timezone: browserTimezone() });
    if (result.error) return showActionError(result.error, form.setError, ["name"]);
    rememberOrganization(result.data.id);
    window.location.assign("/overview");
    await new Promise(() => {});
  });
  return (
    <form onSubmit={submit} noValidate className="grid gap-4">
      <FormError message={form.formState.errors.root?.message} />
      <TextField
        control={form.control}
        name="name"
        label="Organization name"
        autoComplete="organization"
      />
      <SubmitButton pending={form.formState.isSubmitting}>Create organization</SubmitButton>
    </form>
  );
}
