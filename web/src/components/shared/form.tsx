"use client";

import { useId, type ComponentProps, type ReactNode } from "react";
import {
  Controller,
  type Control,
  type FieldPath,
  type FieldValues,
  type UseFormSetError,
} from "react-hook-form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { ApiError, errorMessage } from "@/lib/errors";
import { cn } from "cn";

type ControlProps = { id: string; "aria-invalid": boolean; "aria-describedby"?: string };

/** Label, control, hint and error, connected for screen readers. */
export function Field({
  label,
  error,
  hint,
  optional,
  className,
  children,
}: {
  label: string;
  error?: string;
  hint?: string;
  optional?: boolean;
  className?: string;
  children: (props: ControlProps) => ReactNode;
}) {
  const id = useId();
  const note = error ?? hint;
  return (
    <div className={cn("grid content-start gap-1.5", className)}>
      <Label htmlFor={id}>
        {label}
        {optional && <span className="text-muted-foreground font-normal">Optional</span>}
      </Label>
      {children({
        id,
        "aria-invalid": !!error,
        "aria-describedby": note ? `${id}-note` : undefined,
      })}
      {note && (
        <p
          id={`${id}-note`}
          role={error ? "alert" : undefined}
          className={cn("text-xs", error ? "text-destructive" : "text-muted-foreground")}
        >
          {note}
        </p>
      )}
    </div>
  );
}

type FormFieldProps<T extends FieldValues> = {
  control: Control<T>;
  name: FieldPath<T>;
  label: string;
  hint?: string;
  optional?: boolean;
  className?: string;
};

export function TextField<T extends FieldValues>({
  control,
  name,
  label,
  hint,
  optional,
  className,
  ...input
}: FormFieldProps<T> & Omit<ComponentProps<"input">, "name">) {
  return (
    <Controller
      control={control}
      name={name}
      render={({ field, fieldState }) => (
        <Field {...{ label, hint, optional, className }} error={fieldState.error?.message}>
          {(props) => <Input {...input} {...props} {...field} value={field.value ?? ""} />}
        </Field>
      )}
    />
  );
}

export function TextAreaField<T extends FieldValues>({
  control,
  name,
  label,
  hint,
  optional,
  className,
}: FormFieldProps<T>) {
  return (
    <Controller
      control={control}
      name={name}
      render={({ field, fieldState }) => (
        <Field {...{ label, hint, optional, className }} error={fieldState.error?.message}>
          {(props) => <Textarea rows={3} {...props} {...field} value={field.value ?? ""} />}
        </Field>
      )}
    />
  );
}

export function SelectField<T extends FieldValues>({
  control,
  name,
  label,
  hint,
  className,
  options,
}: FormFieldProps<T> & { options: { value: string; label: string }[] }) {
  return (
    <Controller
      control={control}
      name={name}
      render={({ field, fieldState }) => (
        <Field {...{ label, hint, className }} error={fieldState.error?.message}>
          {(props) => (
            <Select value={field.value} onValueChange={field.onChange}>
              <SelectTrigger {...props} ref={field.ref} className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {options.map((option) => (
                  <SelectItem key={option.value} value={option.value}>
                    {option.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        </Field>
      )}
    />
  );
}

export function FormError({ message }: { message?: string }) {
  if (!message) return null;
  return (
    <p
      role="alert"
      className="border-destructive/40 text-destructive rounded-md border px-3 py-2 text-sm"
    >
      {message}
    </p>
  );
}

export function SubmitButton({
  pending,
  children,
  ...props
}: { pending: boolean } & ComponentProps<typeof Button>) {
  return (
    <Button type="submit" disabled={pending} aria-busy={pending} {...props}>
      {pending ? "Saving…" : children}
    </Button>
  );
}

/** Put API errors next to the fields they belong to, and anything else on top of the form. */
export function showApiError<T extends FieldValues>(
  error: unknown,
  setError: UseFormSetError<T>,
  fields: readonly string[],
) {
  let placed = false;
  if (error instanceof ApiError) {
    for (const [name, message] of Object.entries(error.fields)) {
      if (fields.includes(name)) {
        setError(name as FieldPath<T>, { message }, { shouldFocus: !placed });
        placed = true;
      }
    }
  }
  if (!placed) setError("root", { message: errorMessage(error) });
}
