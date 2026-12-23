"use client";

import { Check, ChevronsUpDown, X } from "lucide-react";
import { useState } from "react";
import { Controller, type Control, type FieldPath, type FieldValues } from "react-hook-form";
import { Field } from "@/components/shared/form";
import { Button } from "@/components/ui/button";
import {
  Command,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useDebounced } from "@/hooks/use-debounced";
import { errorMessage } from "@/lib/errors";
import { useApiList, type Filters } from "@/services/queries";
import type { NamedRef, Page } from "@/types/api";

/** Pick a customer or project. Searches on the server, so it works for long lists. */
export function RecordPicker<T extends FieldValues>({
  control,
  name,
  label,
  path,
  filters,
  className,
}: {
  control: Control<T>;
  /** The form value is the chosen record, or null. */
  name: FieldPath<T>;
  label: string;
  path: "/customers" | "/projects";
  filters?: Filters;
  className?: string;
}) {
  return (
    <Controller
      control={control}
      name={name}
      render={({ field, fieldState }) => (
        <Field label={label} optional error={fieldState.error?.message} className={className}>
          {(props) => (
            <Picker
              {...props}
              label={label}
              path={path}
              filters={filters}
              value={field.value as NamedRef | null}
              onChange={field.onChange}
            />
          )}
        </Field>
      )}
    />
  );
}

function Picker({
  label,
  path,
  filters,
  value,
  onChange,
  ...props
}: {
  id: string;
  label: string;
  path: string;
  filters?: Filters;
  value: NamedRef | null;
  onChange: (value: NamedRef | null) => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div className="flex gap-1">
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            {...props}
            type="button"
            variant="outline"
            aria-label={`${label}: ${value?.name ?? "none"}`}
            className="min-w-0 flex-1 justify-between font-normal"
          >
            <span className={value ? "truncate" : "text-muted-foreground"}>
              {value?.name ?? "None"}
            </span>
            <ChevronsUpDown className="text-muted-foreground size-4" />
          </Button>
        </PopoverTrigger>
        <PopoverContent align="start" className="w-(--radix-popover-trigger-width) min-w-56 p-0">
          <Options
            label={label}
            path={path}
            filters={filters}
            selected={value?.id}
            onSelect={(record) => {
              onChange(record);
              setOpen(false);
            }}
          />
        </PopoverContent>
      </Popover>
      {value && (
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label={`Clear ${label.toLowerCase()}`}
          onClick={() => onChange(null)}
        >
          <X />
        </Button>
      )}
    </div>
  );
}

function Options({
  label,
  path,
  filters,
  selected,
  onSelect,
}: {
  label: string;
  path: string;
  filters?: Filters;
  selected?: string;
  onSelect: (record: NamedRef) => void;
}) {
  const [text, setText] = useState("");
  const search = useDebounced(text.trim());
  const query = useApiList<Page<NamedRef>>(path, {
    ...filters,
    search,
    sort: "name",
    page_size: 20,
  });
  let status: string | null = null;
  if (query.error) status = errorMessage(query.error);
  else if (!query.data) status = "Loading…";
  else if (query.data.items.length === 0) status = "Nothing found.";
  return (
    <Command shouldFilter={false}>
      <CommandInput
        value={text}
        onValueChange={setText}
        maxLength={100}
        placeholder={`Search ${label.toLowerCase()}s`}
      />
      <CommandList>
        {status && (
          <p role="status" className="text-muted-foreground px-3 py-4 text-sm">
            {status}
          </p>
        )}
        <CommandGroup>
          {query.data?.items.map((record) => (
            <CommandItem
              key={record.id}
              value={record.id}
              onSelect={() => onSelect({ id: record.id, name: record.name })}
            >
              <span className="truncate">{record.name}</span>
              {record.id === selected && <Check className="ml-auto" />}
            </CommandItem>
          ))}
        </CommandGroup>
      </CommandList>
    </Command>
  );
}
