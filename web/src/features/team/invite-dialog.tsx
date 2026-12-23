"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import { useWorkspace } from "@/components/layout/workspace";
import {
  Field,
  FormError,
  SelectField,
  showApiError,
  SubmitButton,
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
import { Input } from "@/components/ui/input";
import { assignableRoles } from "@/lib/labels";
import { useApiMutation } from "@/services/queries";
import type { Invitation } from "@/types/api";

const schema = z.object({
  email: z.email("Enter a valid email address.").max(320),
  role: z.enum(["owner", "admin", "manager", "member", "viewer"]),
});
type Values = z.infer<typeof schema>;

function InviteForm({ onDone }: { onDone: () => void }) {
  const { role } = useWorkspace();
  const [link, setLink] = useState<string>();
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { email: "", role: "member" },
  });
  const invite = useApiMutation<Values, { invitation: Invitation; invite_url: string }>(
    (api, values) => api.post("/invitations", values),
    { silent: true, onSuccess: (result) => setLink(result.invite_url) },
  );
  const submit = form.handleSubmit((values) =>
    invite.mutate(values, {
      onError: (error) => showApiError(error, form.setError, ["email", "role"]),
    }),
  );
  if (link) {
    return (
      <div className="grid gap-4">
        <Field
          label="Invitation link"
          hint={`Only ${form.getValues("email")} can use it, for 7 days. It is not shown again.`}
        >
          {(props) => (
            <Input {...props} readOnly value={link} onFocus={(event) => event.target.select()} />
          )}
        </Field>
        <DialogFooter>
          <Button
            variant="outline"
            onClick={() =>
              navigator.clipboard.writeText(link).then(
                () => toast.success("Link copied"),
                () => toast.error("Copying is blocked here. Select the link and copy it."),
              )
            }
          >
            Copy link
          </Button>
          <Button onClick={onDone}>Done</Button>
        </DialogFooter>
      </div>
    );
  }
  return (
    <form onSubmit={submit} noValidate className="grid gap-4">
      <FormError message={form.formState.errors.root?.message} />
      <TextField control={form.control} name="email" label="Email" type="email" />
      <SelectField
        control={form.control}
        name="role"
        label="Role"
        options={assignableRoles(role)}
      />
      <DialogFooter>
        <SubmitButton pending={invite.isPending}>Create invitation</SubmitButton>
      </DialogFooter>
    </form>
  );
}

export function InviteDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { organization } = useWorkspace();
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Invite someone to {organization.name}</DialogTitle>
          <DialogDescription>
            They get an email, and you get a link you can send them yourself.
          </DialogDescription>
        </DialogHeader>
        <InviteForm onDone={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  );
}
