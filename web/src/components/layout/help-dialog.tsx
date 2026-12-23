"use client";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ROLE } from "@/lib/labels";

const TOPICS = [
  ["Customers", "The people and companies you work for. Everything else can be linked to them."],
  ["Projects", "Work for a customer. Progress is counted from the project's commitments."],
  ["Commitments", "Something a person agreed to do, with an owner and a due date."],
  ["Documents", "PDF, Word, text and Markdown files, linked to a customer or project."],
];

export function HelpDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>How Nexora AI works</DialogTitle>
          <DialogDescription>
            Press{" "}
            <kbd className="bg-muted rounded border px-1.5 py-0.5 font-sans text-xs">Ctrl K</kbd> or{" "}
            <kbd className="bg-muted rounded border px-1.5 py-0.5 font-sans text-xs">⌘ K</kbd> on
            any page to search.
          </DialogDescription>
        </DialogHeader>
        <dl className="grid gap-3 text-sm">
          {TOPICS.map(([term, text]) => (
            <div key={term}>
              <dt className="font-medium">{term}</dt>
              <dd className="text-muted-foreground">{text}</dd>
            </div>
          ))}
        </dl>
        <h3 className="mt-2 text-sm font-medium">What each role can do</h3>
        <dl className="grid gap-2 text-sm">
          {Object.values(ROLE).map((role) => (
            <div key={role.label} className="grid grid-cols-[5rem_1fr] gap-2">
              <dt>{role.label}</dt>
              <dd className="text-muted-foreground">{role.description}</dd>
            </div>
          ))}
        </dl>
      </DialogContent>
    </Dialog>
  );
}
