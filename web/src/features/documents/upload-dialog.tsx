"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import { Field, FormError, showApiError, SubmitButton, TextField } from "@/components/shared/form";
import { RecordPicker } from "@/components/shared/record-picker";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useApiMutation } from "@/services/queries";
import type { BusinessDocument, NamedRef } from "@/types/api";

// The API checks the size and the content again. This only saves a wasted upload.
const MAX_UPLOAD_MB = 25;
const ACCEPT = ".pdf,.docx,.txt,.md";
const reference = z.object({ id: z.string(), name: z.string() }).nullable();

export function fileProblem(file: File | undefined): string | undefined {
  if (!file) return "Choose a file.";
  if (!/\.(pdf|docx|txt|md)$/i.test(file.name)) return "Choose a PDF, DOCX, TXT or MD file.";
  if (file.size === 0) return "This file is empty.";
  if (file.size > MAX_UPLOAD_MB * 1024 * 1024) return `Files can be up to ${MAX_UPLOAD_MB} MB.`;
}

const uploadSchema = z.object({
  file: z.custom<File | undefined>().superRefine((file, context) => {
    const problem = fileProblem(file);
    if (problem) context.addIssue({ code: "custom", message: problem });
  }),
  title: z.string().trim().max(255),
  customer_id: reference,
  project_id: reference,
});
type Values = z.infer<typeof uploadSchema>;

function UploadForm({
  customer,
  project,
  onDone,
}: {
  customer?: NamedRef;
  project?: NamedRef;
  onDone: () => void;
}) {
  const form = useForm<Values>({
    resolver: zodResolver(uploadSchema),
    defaultValues: {
      file: undefined,
      title: "",
      customer_id: customer ?? null,
      project_id: project ?? null,
    },
  });
  const upload = useApiMutation<Values, BusinessDocument>(
    (api, values) => {
      const body = new FormData();
      if (values.title) body.set("title", values.title);
      if (values.customer_id) body.set("customer_id", values.customer_id.id);
      if (values.project_id) body.set("project_id", values.project_id.id);
      body.set("file", values.file!);
      return api.post("/documents", body);
    },
    { success: "Document uploaded", silent: true, onSuccess: onDone },
  );
  const submit = form.handleSubmit((values) =>
    upload.mutate(values, {
      onError: (error) =>
        showApiError(error, form.setError, ["file", "title", "customer_id", "project_id"]),
    }),
  );
  const { control } = form;
  const chosenCustomer = useWatch({ control, name: "customer_id" });
  return (
    <form onSubmit={submit} noValidate className="grid gap-4">
      <FormError message={form.formState.errors.root?.message} />
      <Field
        label="File"
        error={form.formState.errors.file?.message}
        hint={`PDF, DOCX, TXT or MD, up to ${MAX_UPLOAD_MB} MB.`}
      >
        {(props) => (
          <Input
            {...props}
            type="file"
            accept={ACCEPT}
            onChange={(event) =>
              form.setValue("file", event.target.files?.[0], { shouldValidate: true })
            }
          />
        )}
      </Field>
      <TextField
        control={control}
        name="title"
        label="Title"
        optional
        hint="Uses the file name when empty."
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <RecordPicker control={control} name="customer_id" label="Customer" path="/customers" />
        <RecordPicker
          control={control}
          name="project_id"
          label="Project"
          path="/projects"
          filters={{ customer_id: chosenCustomer?.id }}
        />
      </div>
      <DialogFooter>
        <SubmitButton pending={upload.isPending}>Upload</SubmitButton>
      </DialogFooter>
    </form>
  );
}

export function UploadDialog({
  open,
  onOpenChange,
  ...links
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  customer?: NamedRef;
  project?: NamedRef;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Upload a document</DialogTitle>
          <DialogDescription>
            Link it to a customer or project so their team can find it.
          </DialogDescription>
        </DialogHeader>
        <UploadForm {...links} onDone={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  );
}
