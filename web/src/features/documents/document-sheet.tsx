"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import { Person } from "@/components/shared/badges";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { FormError, showApiError, SubmitButton, TextField } from "@/components/shared/form";
import { Details } from "@/components/shared/page";
import { RecordPicker } from "@/components/shared/record-picker";
import { QueryBoundary } from "@/components/shared/states";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { formatBytes, formatDateTime } from "@/lib/format";
import { DOCUMENT_TYPE } from "@/lib/labels";
import { useApiMutation, useApiQuery } from "@/services/queries";
import type { BusinessDocument } from "@/types/api";

export function DocumentSheet({ id, onClose }: { id: string | undefined; onClose: () => void }) {
  return (
    <Sheet open={!!id} onOpenChange={(open) => !open && onClose()}>
      <SheetContent className="w-full gap-0 overflow-y-auto sm:max-w-lg">
        {id && <Content id={id} onClose={onClose} />}
      </SheetContent>
    </Sheet>
  );
}

function Content({ id, onClose }: { id: string; onClose: () => void }) {
  const query = useApiQuery<BusinessDocument>(`/documents/${id}`);
  return (
    <>
      <SheetHeader className="pr-12">
        <SheetTitle className="break-words">{query.data?.title ?? "Document"}</SheetTitle>
        <SheetDescription className="sr-only">Document details</SheetDescription>
      </SheetHeader>
      <QueryBoundary query={query} rows={4}>
        {(document) => <Body document={document} onClose={onClose} />}
      </QueryBoundary>
    </>
  );
}

function Body({ document, onClose }: { document: BusinessDocument; onClose: () => void }) {
  const [editing, setEditing] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const download = useApiMutation((api) =>
    api.download(`/documents/${document.id}/download`, document.filename),
  );
  const remove = useApiMutation((api) => api.delete(`/documents/${document.id}`), {
    success: "Document deleted",
    deletes: `/documents/${document.id}`,
    onSuccess: onClose,
  });
  return (
    <>
      <div className="flex flex-wrap gap-2 px-4 pb-2">
        <Button size="sm" disabled={download.isPending} onClick={() => download.mutate()}>
          {download.isPending ? "Downloading…" : "Download"}
        </Button>
        {document.can_edit && (
          <>
            <Button size="sm" variant="outline" onClick={() => setEditing(true)}>
              Edit
            </Button>
            <Button size="sm" variant="outline" onClick={() => setConfirming(true)}>
              Delete
            </Button>
          </>
        )}
      </div>
      <Details
        items={[
          ["File", document.filename],
          ["Type", `${DOCUMENT_TYPE[document.file_type]}, ${formatBytes(document.size_bytes)}`],
          [
            "Customer",
            document.customer && (
              <Link href={`/customers/${document.customer.id}`} className="hover:underline">
                {document.customer.name}
              </Link>
            ),
          ],
          [
            "Project",
            document.project && (
              <Link href={`/projects/${document.project.id}`} className="hover:underline">
                {document.project.name}
              </Link>
            ),
          ],
          ["Uploaded by", <Person key="uploader" user={document.uploader} />],
          ["Uploaded", formatDateTime(document.created_at)],
        ]}
      />
      <Dialog open={editing} onOpenChange={setEditing}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit document</DialogTitle>
            <DialogDescription>
              The file stays the same. To replace it, upload a new one.
            </DialogDescription>
          </DialogHeader>
          <EditForm document={document} onDone={() => setEditing(false)} />
        </DialogContent>
      </Dialog>
      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title={`Delete ${document.title}?`}
        description="The file is removed from storage. This cannot be undone."
        confirmLabel="Delete"
        pending={remove.isPending}
        onConfirm={() => remove.mutate()}
      />
    </>
  );
}

const reference = z.object({ id: z.string(), name: z.string() }).nullable();
const editSchema = z.object({
  title: z.string().trim().min(1, "Enter a title.").max(255),
  customer_id: reference,
  project_id: reference,
});

function EditForm({ document, onDone }: { document: BusinessDocument; onDone: () => void }) {
  const form = useForm<z.infer<typeof editSchema>>({
    resolver: zodResolver(editSchema),
    defaultValues: {
      title: document.title,
      customer_id: document.customer,
      project_id: document.project,
    },
  });
  const save = useApiMutation<z.infer<typeof editSchema>, BusinessDocument>(
    (api, values) =>
      api.patch(`/documents/${document.id}`, {
        title: values.title,
        customer_id: values.customer_id?.id ?? null,
        project_id: values.project_id?.id ?? null,
      }),
    { success: "Document saved", silent: true, onSuccess: onDone },
  );
  const submit = form.handleSubmit((values) =>
    save.mutate(values, {
      onError: (error) => showApiError(error, form.setError, Object.keys(editSchema.shape)),
    }),
  );
  const { control } = form;
  const chosenCustomer = useWatch({ control, name: "customer_id" });
  return (
    <form onSubmit={submit} noValidate className="grid gap-4">
      <FormError message={form.formState.errors.root?.message} />
      <TextField control={control} name="title" label="Title" />
      <RecordPicker control={control} name="customer_id" label="Customer" path="/customers" />
      <RecordPicker
        control={control}
        name="project_id"
        label="Project"
        path="/projects"
        filters={{ customer_id: chosenCustomer?.id }}
      />
      <DialogFooter>
        <SubmitButton pending={save.isPending}>Save changes</SubmitButton>
      </DialogFooter>
    </form>
  );
}
