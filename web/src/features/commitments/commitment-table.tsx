"use client";

import { cn } from "cn";
import { useWorkspace } from "@/components/layout/workspace";
import { DueDate, Person, StatusBadge } from "@/components/shared/badges";
import { Pagination } from "@/components/shared/list-controls";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { COMMITMENT_STATUS, isClosed, PRIORITY } from "@/lib/labels";
import { useApiMutation } from "@/services/queries";
import type { Commitment, Page } from "@/types/api";

/** Tick to complete, untick to reopen. */
export function CompleteCheckbox({ commitment }: { commitment: Commitment }) {
  const done = commitment.status === "completed";
  const toggle = useApiMutation<void, Commitment>(
    (api) => api.patch(`/commitments/${commitment.id}`, { status: done ? "pending" : "completed" }),
    { success: done ? "Commitment reopened" : "Commitment completed" },
  );
  return (
    <Checkbox
      checked={done}
      disabled={!commitment.can_edit || toggle.isPending || commitment.status === "cancelled"}
      aria-label={done ? `Reopen ${commitment.title}` : `Complete ${commitment.title}`}
      onCheckedChange={() => toggle.mutate()}
      // Larger touch area than the visible box, above the row link.
      className="relative z-10 before:absolute before:-inset-2.5"
    />
  );
}

export function CommitmentTable({
  data,
  onPage,
  onOpen,
}: {
  data: Page<Commitment>;
  onPage: (page: number) => void;
  onOpen: (id: string) => void;
}) {
  const { today } = useWorkspace();
  return (
    <>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="w-10">
              <span className="sr-only">Done</span>
            </TableHead>
            <TableHead>Commitment</TableHead>
            <TableHead>Due</TableHead>
            <TableHead className="hidden sm:table-cell">Priority</TableHead>
            <TableHead className="hidden md:table-cell">Status</TableHead>
            <TableHead className="hidden lg:table-cell">Assigned to</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {data.items.map((commitment) => {
            const closed = isClosed(commitment.status);
            const context = [commitment.customer?.name, commitment.project?.name].filter(Boolean);
            return (
              <TableRow key={commitment.id} className="relative">
                <TableCell>
                  <CompleteCheckbox commitment={commitment} />
                </TableCell>
                <TableCell className="max-w-64 whitespace-normal">
                  <button
                    type="button"
                    onClick={() => onOpen(commitment.id)}
                    className={cn(
                      "text-left font-medium after:absolute after:inset-0 hover:underline",
                      closed && "text-muted-foreground line-through",
                    )}
                  >
                    {commitment.title}
                  </button>
                  {context.length > 0 && (
                    <p className="text-muted-foreground text-xs">{context.join(" · ")}</p>
                  )}
                </TableCell>
                <TableCell>
                  <DueDate
                    value={commitment.due_date}
                    overdue={commitment.is_overdue}
                    today={today}
                    closed={closed}
                  />
                </TableCell>
                <TableCell className="hidden sm:table-cell">
                  <StatusBadge {...PRIORITY[commitment.priority]} />
                </TableCell>
                <TableCell className="hidden md:table-cell">
                  <StatusBadge {...COMMITMENT_STATUS[commitment.status]} />
                </TableCell>
                <TableCell className="hidden lg:table-cell">
                  <Person user={commitment.assignee} />
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
      <Pagination page={data.page} pageSize={data.page_size} total={data.total} onChange={onPage} />
    </>
  );
}
