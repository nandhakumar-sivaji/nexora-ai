"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "zod";
import {
  FormError,
  SelectField,
  showApiError,
  SubmitButton,
  TextAreaField,
  TextField,
} from "@/components/shared/form";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { CUSTOMER_STATUS, options } from "@/lib/labels";
import { UNASSIGNED, useAssigneeOptions } from "@/services/members";
import { useApiMutation } from "@/services/queries";
import type { Customer } from "@/types/api";

const schema = z.object({
  name: z.string().trim().min(1, "Enter a name.").max(160),
  company_name: z.string().trim().max(160),
  email: z.union([z.literal(""), z.email("Enter a valid email address.")]),
  phone: z.string().trim().max(40, "Use at most 40 characters."),
  industry: z.string().trim().max(80),
  address: z.string().trim().max(500),
  status: z.enum(["lead", "active", "inactive"]),
  assigned_user_id: z.string(),
  notes: z.string().trim().max(10_000),
});
type Values = z.infer<typeof schema>;
const FIELDS = Object.keys(schema.shape);

function CustomerForm({
  customer,
  onDone,
}: {
  customer?: Customer;
  onDone: (customer: Customer) => void;
}) {
  const assignees = useAssigneeOptions();
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: customer?.name ?? "",
      company_name: customer?.company_name ?? "",
      email: customer?.email ?? "",
      phone: customer?.phone ?? "",
      industry: customer?.industry ?? "",
      address: customer?.address ?? "",
      status: customer?.status ?? "active",
      assigned_user_id: customer?.assignee?.id ?? UNASSIGNED,
      notes: customer?.notes ?? "",
    },
  });
  const save = useApiMutation<Values, Customer>(
    (api, values) => {
      const body = {
        ...values,
        assigned_user_id: values.assigned_user_id === UNASSIGNED ? null : values.assigned_user_id,
      };
      return customer ? api.patch(`/customers/${customer.id}`, body) : api.post("/customers", body);
    },
    { success: customer ? "Customer saved" : "Customer created", silent: true, onSuccess: onDone },
  );
  const submit = form.handleSubmit((values) =>
    save.mutate(values, { onError: (error) => showApiError(error, form.setError, FIELDS) }),
  );
  const { control } = form;
  return (
    <form onSubmit={submit} noValidate className="grid gap-4">
      <FormError message={form.formState.errors.root?.message} />
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField control={control} name="name" label="Name" />
        <TextField control={control} name="company_name" label="Company" optional />
        <TextField control={control} name="email" label="Email" type="email" optional />
        <TextField control={control} name="phone" label="Phone" type="tel" optional />
        <TextField control={control} name="industry" label="Industry" optional />
        <SelectField
          control={control}
          name="status"
          label="Status"
          options={options(CUSTOMER_STATUS)}
        />
        <SelectField
          control={control}
          name="assigned_user_id"
          label="Assigned to"
          options={[{ value: UNASSIGNED, label: "No one" }, ...assignees]}
        />
        <TextField control={control} name="address" label="Address" optional />
      </div>
      <TextAreaField control={control} name="notes" label="Notes" optional />
      <DialogFooter>
        <SubmitButton pending={save.isPending}>
          {customer ? "Save changes" : "Create customer"}
        </SubmitButton>
      </DialogFooter>
    </form>
  );
}

export function CustomerDialog({
  open,
  onOpenChange,
  customer,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  customer?: Customer;
  onSaved?: (customer: Customer) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{customer ? "Edit customer" : "New customer"}</DialogTitle>
          <DialogDescription>
            {customer ? "Changes are added to the activity history." : "Only the name is required."}
          </DialogDescription>
        </DialogHeader>
        <CustomerForm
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

export function NewCustomerButton({ onClick }: { onClick: () => void }) {
  return <Button onClick={onClick}>New customer</Button>;
}
