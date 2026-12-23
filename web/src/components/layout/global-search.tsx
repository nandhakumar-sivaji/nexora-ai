"use client";

import { CircleCheckBig, FileText, FolderKanban, Search, UsersRound } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  CommandDialog,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { useDebounced } from "@/hooks/use-debounced";
import { errorMessage } from "@/lib/errors";
import { entityHref } from "@/lib/labels";
import { useApiQuery } from "@/services/queries";
import type { SearchHit } from "@/types/api";

const GROUPS = [
  { type: "customer", label: "Customers", icon: UsersRound },
  { type: "project", label: "Projects", icon: FolderKanban },
  { type: "commitment", label: "Commitments", icon: CircleCheckBig },
  { type: "document", label: "Documents", icon: FileText },
] as const;

export function GlobalSearch() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const term = useDebounced(text.trim(), 200);
  const results = useApiQuery<SearchHit[]>(
    "/search",
    { q: term },
    { enabled: open && term.length >= 2 },
  );

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setOpen((value) => !value);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const hits = term.length >= 2 ? results.data : undefined;
  let status: string | null = null;
  if (term.length < 2) status = "Type at least 2 letters.";
  else if (results.error) status = errorMessage(results.error);
  else if (!hits) status = "Searching…";
  else if (hits.length === 0) status = `Nothing found for “${term}”.`;

  return (
    <>
      <Button
        variant="outline"
        className="text-muted-foreground hidden w-56 justify-start font-normal md:flex"
        onClick={() => setOpen(true)}
      >
        <Search /> Search
        <kbd className="ml-auto font-sans text-xs">Ctrl K</kbd>
      </Button>
      <Button
        variant="ghost"
        size="icon"
        className="md:hidden"
        aria-label="Search"
        onClick={() => setOpen(true)}
      >
        <Search />
      </Button>
      <CommandDialog
        open={open}
        onOpenChange={(value) => {
          setOpen(value);
          if (!value) setText("");
        }}
        title="Search"
        description="Search customers, projects, commitments and documents"
        shouldFilter={false}
      >
        <CommandInput
          value={text}
          onValueChange={setText}
          maxLength={100}
          placeholder="Search customers, projects, commitments, documents"
        />
        <CommandList>
          {status && (
            <p role="status" className="text-muted-foreground px-4 py-6 text-center text-sm">
              {status}
            </p>
          )}
          {GROUPS.map(({ type, label, icon: Icon }) => {
            const items = hits?.filter((hit) => hit.type === type) ?? [];
            if (items.length === 0) return null;
            return (
              <CommandGroup key={type} heading={label}>
                {items.map((hit) => (
                  <CommandItem
                    key={hit.id}
                    value={hit.id}
                    onSelect={() => {
                      setOpen(false);
                      setText("");
                      router.push(entityHref(hit.type, hit.id));
                    }}
                  >
                    <Icon aria-hidden />
                    <span className="truncate">{hit.title}</span>
                    {hit.subtitle && (
                      <span className="text-muted-foreground ml-auto truncate text-xs">
                        {hit.subtitle}
                      </span>
                    )}
                  </CommandItem>
                ))}
              </CommandGroup>
            );
          })}
        </CommandList>
      </CommandDialog>
    </>
  );
}
