"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useForm, useWatch } from "react-hook-form";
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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { COMMITMENT_STATUS, options, PRIORITY } from "@/lib/labels";
import { UNASSIGNED, useAssigneeOptions } from "@/services/members";
import { useApiMutation } from "@/services/queries";
import type { Commitment, NamedRef } from "@/types/api";

const reference = z.object({ id: z.string(), name: z.string() }).nullable();
const schema = z.object({
  title: z.string().trim().min(1, "Enter what was agreed.").max(200, "Use at most 200 characters."),
  description: z.string().trim().max(10_000),
  status: z.enum(["pending", "in_progress", "completed", "cancelled"]),
  priority: z.enum(["low", "medium", "high", "urgent"]),
  due_date: z.string(),
  customer_id: reference,
  project_id: reference,
  assigned_user_id: z.string(),
});
type Values = z.infer<typeof schema>;
const FIELDS = Object.keys(schema.shape);

function CommitmentForm({
  commitment,
  customer,
  project,
  onDone,
}: {
  commitment?: Commitment;
  customer?: NamedRef;
  project?: NamedRef;
  onDone: () => void;
}) {
  const assignees = useAssigneeOptions();
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      title: commitment?.title ?? "",
      description: commitment?.description ?? "",
      status: commitment?.status ?? "pending",
      priority: commitment?.priority ?? "medium",
      due_date: commitment?.due_date ?? "",
      customer_id: commitment ? commitment.customer : (customer ?? null),
      project_id: commitment ? commitment.project : (project ?? null),
      assigned_user_id: commitment?.assignee?.id ?? UNASSIGNED,
    },
  });
  const save = useApiMutation<Values, Commitment>(
    (api, values) => {
      const body = {
        ...values,
        due_date: values.due_date || null,
        customer_id: values.customer_id?.id ?? null,
        project_id: values.project_id?.id ?? null,
        assigned_user_id: values.assigned_user_id === UNASSIGNED ? null : values.assigned_user_id,
      };
      return commitment
        ? api.patch(`/commitments/${commitment.id}`, body)
        : api.post("/commitments", body);
    },
    {
      success: commitment ? "Commitment saved" : "Commitment created",
      silent: true,
      onSuccess: onDone,
    },
  );
  const submit = form.handleSubmit((values) =>
    save.mutate(values, { onError: (error) => showApiError(error, form.setError, FIELDS) }),
  );
  const { control } = form;
  const chosenCustomer = useWatch({ control, name: "customer_id" });
  return (
    <form onSubmit={submit} noValidate className="grid gap-4">
      <FormError message={form.formState.errors.root?.message} />
      <TextField control={control} name="title" label="What was agreed" />
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField control={control} name="due_date" label="Due date" type="date" optional />
        <SelectField
          control={control}
          name="assigned_user_id"
          label="Assigned to"
          options={[{ value: UNASSIGNED, label: "No one" }, ...assignees]}
        />
        <SelectField
          control={control}
          name="priority"
          label="Priority"
          options={options(PRIORITY)}
        />
        <SelectField
          control={control}
          name="status"
          label="Status"
          options={options(COMMITMENT_STATUS)}
        />
        <RecordPicker control={control} name="customer_id" label="Customer" path="/customers" />
        <RecordPicker
          control={control}
          name="project_id"
          label="Project"
          path="/projects"
          filters={{ customer_id: chosenCustomer?.id }}
        />
      </div>
      <TextAreaField control={control} name="description" label="Details" optional />
      <DialogFooter>
        <SubmitButton pending={save.isPending}>
          {commitment ? "Save changes" : "Create commitment"}
        </SubmitButton>
      </DialogFooter>
    </form>
  );
}

export function CommitmentDialog({
  open,
  onOpenChange,
  ...form
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  commitment?: Commitment;
  customer?: NamedRef;
  project?: NamedRef;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{form.commitment ? "Edit commitment" : "New commitment"}</DialogTitle>
          <DialogDescription>Something a person agreed to do, and by when.</DialogDescription>
        </DialogHeader>
        <CommitmentForm {...form} onDone={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  );
}
