"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { useWorkspace } from "@/components/layout/workspace";
import {
  FormError,
  SelectField,
  showApiError,
  SubmitButton,
  TextField,
} from "@/components/shared/form";
import { Details, Panel } from "@/components/shared/page";
import { formatDate } from "@/lib/format";
import { useApiMutation } from "@/services/queries";
import type { Organization } from "@/types/api";

const schema = z.object({
  name: z.string().trim().min(2, "Use at least 2 characters.").max(120),
  industry: z.string().trim().max(80),
  website: z
    .string()
    .trim()
    .max(300)
    .refine((value) => !value || /^https?:\/\//.test(value), {
      message: "Enter a full address that starts with https://",
    }),
  timezone: z.string(),
});
type Values = z.infer<typeof schema>;

function timezones(current: string) {
  return [...new Set([current, "UTC", ...Intl.supportedValuesOf("timeZone")])]
    .sort()
    .map((value) => ({ value, label: value.replaceAll("_", " ") }));
}

export function OrganizationSettings() {
  const { organization, can } = useWorkspace();
  if (can("org:update")) return <OrganizationForm organization={organization} />;
  return (
    <Panel>
      <Details
        items={[
          ["Name", organization.name],
          ["Industry", organization.industry],
          ["Website", organization.website],
          ["Time zone", organization.timezone],
          ["Created", formatDate(organization.created_at)],
        ]}
      />
    </Panel>
  );
}

function OrganizationForm({ organization }: { organization: Organization }) {
  const router = useRouter();
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: organization.name,
      industry: organization.industry ?? "",
      website: organization.website ?? "",
      timezone: organization.timezone,
    },
  });
  const save = useApiMutation<Values, Organization>(
    (api, values) => api.put("/organization", values),
    { success: "Organization saved", silent: true, onSuccess: () => router.refresh() },
  );
  const submit = form.handleSubmit((values) =>
    save.mutate(values, {
      onError: (error) => showApiError(error, form.setError, Object.keys(schema.shape)),
    }),
  );
  const { control } = form;
  return (
    <Panel>
      <form onSubmit={submit} noValidate className="grid gap-4 p-4">
        <FormError message={form.formState.errors.root?.message} />
        <TextField control={control} name="name" label="Name" />
        <TextField control={control} name="industry" label="Industry" optional />
        <TextField control={control} name="website" label="Website" type="url" optional />
        <SelectField
          control={control}
          name="timezone"
          label="Time zone"
          hint="Decides when a due date counts as today or overdue."
          options={timezones(organization.timezone)}
        />
        <div>
          <SubmitButton pending={save.isPending}>Save changes</SubmitButton>
        </div>
      </form>
    </Panel>
  );
}
