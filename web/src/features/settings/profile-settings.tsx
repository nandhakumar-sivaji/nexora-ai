"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { useWorkspace } from "@/components/layout/workspace";
import { Field, FormError, showApiError, SubmitButton, TextField } from "@/components/shared/form";
import { Panel } from "@/components/shared/page";
import { Input } from "@/components/ui/input";
import { useApiMutation } from "@/services/queries";
import type { User } from "@/types/api";

const schema = z.object({
  full_name: z.string().trim().min(1, "Enter your name.").max(120),
  job_title: z.string().trim().max(120),
});
type Values = z.infer<typeof schema>;

export function ProfileSettings() {
  const { user } = useWorkspace();
  const router = useRouter();
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { full_name: user.full_name, job_title: user.job_title ?? "" },
  });
  const save = useApiMutation<Values, User>((api, values) => api.put("/auth/me", values), {
    success: "Profile saved",
    silent: true,
    onSuccess: () => router.refresh(),
  });
  const submit = form.handleSubmit((values) =>
    save.mutate(values, {
      onError: (error) => showApiError(error, form.setError, ["full_name", "job_title"]),
    }),
  );
  return (
    <Panel>
      <form onSubmit={submit} noValidate className="grid gap-4 p-4">
        <FormError message={form.formState.errors.root?.message} />
        <TextField control={form.control} name="full_name" label="Full name" autoComplete="name" />
        <TextField
          control={form.control}
          name="job_title"
          label="Job title"
          autoComplete="organization-title"
          optional
        />
        <Field label="Email" hint="The email address of an account cannot be changed.">
          {(props) => <Input {...props} value={user.email} readOnly />}
        </Field>
        <div>
          <SubmitButton pending={save.isPending}>Save changes</SubmitButton>
        </div>
      </form>
    </Panel>
  );
}
