"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm } from "react-hook-form";
import { z } from "zod";
import {
  FormError,
  SelectField,
  showApiError,
  SubmitButton,
  TextAreaField,
  TextField,
} from "@/components/shared/form";
import { RecordPicker } from "@/components/shared/record-picker";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { options, PROJECT_STATUS } from "@/lib/labels";
import { useMembers } from "@/services/members";
import { useApiMutation } from "@/services/queries";
import type { NamedRef, Project } from "@/types/api";

const schema = z
  .object({
    name: z.string().trim().min(1, "Enter a name.").max(160),
    description: z.string().trim().max(10_000),
    status: z.enum(["planning", "in_progress", "on_hold", "completed", "cancelled"]),
    customer_id: z.object({ id: z.string(), name: z.string() }).nullable(),
    start_date: z.string(),
    deadline: z.string(),
    member_ids: z.array(z.string()),
  })
  .refine((value) => !value.start_date || !value.deadline || value.deadline >= value.start_date, {
    path: ["deadline"],
    message: "The deadline must be after the start date.",
  });
type Values = z.infer<typeof schema>;
const FIELDS = Object.keys(schema.shape);

function ProjectForm({
  project,
  customer,
  onDone,
}: {
  project?: Project;
  customer?: NamedRef;
  onDone: (project: Project) => void;
}) {
  const members = useMembers();
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: project?.name ?? "",
      description: project?.description ?? "",
      status: project?.status ?? "planning",
      customer_id: project ? project.customer : (customer ?? null),
      start_date: project?.start_date ?? "",
      deadline: project?.deadline ?? "",
      member_ids: project?.members.map((member) => member.id) ?? [],
    },
  });
  const save = useApiMutation<Values, Project>(
    (api, values) => {
      const body = {
        ...values,
        customer_id: values.customer_id?.id ?? null,
        start_date: values.start_date || null,
        deadline: values.deadline || null,
      };
      return project ? api.patch(`/projects/${project.id}`, body) : api.post("/projects", body);
    },
    { success: project ? "Project saved" : "Project created", silent: true, onSuccess: onDone },
  );
  const submit = form.handleSubmit((values) =>
    save.mutate(values, { onError: (error) => showApiError(error, form.setError, FIELDS) }),
  );
  const { control } = form;
  return (
    <form onSubmit={submit} noValidate className="grid gap-4">
      <FormError message={form.formState.errors.root?.message} />
      <TextField control={control} name="name" label="Name" />
      <div className="grid gap-4 sm:grid-cols-2">
        <RecordPicker control={control} name="customer_id" label="Customer" path="/customers" />
        <SelectField
          control={control}
          name="status"
          label="Status"
          options={options(PROJECT_STATUS)}
        />
        <TextField control={control} name="start_date" label="Start date" type="date" optional />
        <TextField control={control} name="deadline" label="Deadline" type="date" optional />
      </div>
      <TextAreaField control={control} name="description" label="Description" optional />
      <Controller
        control={control}
        name="member_ids"
        render={({ field, fieldState }) => (
          <fieldset>
            <legend className="mb-1.5 text-sm font-medium">Team</legend>
            <div className="max-h-40 overflow-y-auto rounded-md border p-1">
              {members.isPending && (
                <p className="text-muted-foreground px-2 py-1.5 text-sm">Loading…</p>
              )}
              {members.data?.map((member) => (
                <label
                  key={member.user_id}
                  className="hover:bg-accent flex items-center gap-2.5 rounded px-2 py-1.5 text-sm"
                >
                  <Checkbox
                    checked={field.value.includes(member.user_id)}
                    onCheckedChange={(checked) =>
                      field.onChange(
                        checked
                          ? [...field.value, member.user_id]
                          : field.value.filter((id) => id !== member.user_id),
                      )
                    }
                  />
                  <span className="truncate">{member.full_name}</span>
                </label>
              ))}
            </div>
            {fieldState.error && (
              <p role="alert" className="text-destructive mt-1.5 text-xs">
                {fieldState.error.message}
              </p>
            )}
          </fieldset>
        )}
      />
      <DialogFooter>
        <SubmitButton pending={save.isPending}>
          {project ? "Save changes" : "Create project"}
        </SubmitButton>
      </DialogFooter>
    </form>
  );
}

export function ProjectDialog({
  open,
  onOpenChange,
  project,
  customer,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  project?: Project;
  customer?: NamedRef;
  onSaved?: (project: Project) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{project ? "Edit project" : "New project"}</DialogTitle>
          <DialogDescription>
            People you add to the team can see this project and its customer.
          </DialogDescription>
        </DialogHeader>
        <ProjectForm
          project={project}
          customer={customer}
          onDone={(saved) => {
            onOpenChange(false);
            onSaved?.(saved);
          }}
        />
      </DialogContent>
    </Dialog>
  );
}
