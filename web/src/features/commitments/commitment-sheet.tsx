"use client";

import Link from "next/link";
import { useState } from "react";
import { useWorkspace } from "@/components/layout/workspace";
import { DueDate, Person, StatusBadge } from "@/components/shared/badges";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { Details } from "@/components/shared/page";
import { QueryBoundary } from "@/components/shared/states";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { ActivityItems } from "@/features/activity/activity-feed";
import { CommitmentDialog } from "@/features/commitments/commitment-form";
import { formatDateTime } from "@/lib/format";
import { COMMITMENT_STATUS, isClosed, PRIORITY } from "@/lib/labels";
import { useApiMutation, useApiQuery } from "@/services/queries";
import type { Activity, Commitment, Page } from "@/types/api";

/** One commitment in a side panel, with its history. */
export function CommitmentSheet({ id, onClose }: { id: string | undefined; onClose: () => void }) {
  return (
    <Sheet open={!!id} onOpenChange={(open) => !open && onClose()}>
      <SheetContent className="w-full gap-0 overflow-y-auto sm:max-w-lg">
        {id && <Content id={id} onClose={onClose} />}
      </SheetContent>
    </Sheet>
  );
}

function Content({ id, onClose }: { id: string; onClose: () => void }) {
  const query = useApiQuery<Commitment>(`/commitments/${id}`);
  return (
    <>
      <SheetHeader className="pr-12">
        <SheetTitle className="break-words">{query.data?.title ?? "Commitment"}</SheetTitle>
        <SheetDescription className="sr-only">Commitment details and history</SheetDescription>
      </SheetHeader>
      <QueryBoundary query={query} rows={4}>
        {(commitment) => <Body commitment={commitment} onClose={onClose} />}
      </QueryBoundary>
    </>
  );
}

function Body({ commitment, onClose }: { commitment: Commitment; onClose: () => void }) {
  const { today } = useWorkspace();
  const [editing, setEditing] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const history = useApiQuery<Page<Activity>>("/activity", {
    entity_id: commitment.id,
    page_size: 50,
  });
  const done = commitment.status === "completed";
  const toggle = useApiMutation<void, Commitment>(
    (api) => api.patch(`/commitments/${commitment.id}`, { status: done ? "pending" : "completed" }),
    { success: done ? "Commitment reopened" : "Commitment completed" },
  );
  const remove = useApiMutation((api) => api.delete(`/commitments/${commitment.id}`), {
    success: "Commitment deleted",
    deletes: `/commitments/${commitment.id}`,
    onSuccess: onClose,
  });
  return (
    <>
      {(commitment.can_edit || commitment.can_delete) && (
        <div className="flex flex-wrap gap-2 px-4 pb-2">
          {commitment.can_edit && (
            <>
              <Button size="sm" disabled={toggle.isPending} onClick={() => toggle.mutate()}>
                {done ? "Reopen" : "Mark complete"}
              </Button>
              <Button size="sm" variant="outline" onClick={() => setEditing(true)}>
                Edit
              </Button>
            </>
          )}
          {commitment.can_delete && (
            <Button size="sm" variant="outline" onClick={() => setConfirming(true)}>
              Delete
            </Button>
          )}
        </div>
      )}
      <Details
        items={[
          ["Status", <StatusBadge key="s" {...COMMITMENT_STATUS[commitment.status]} />],
          ["Priority", <StatusBadge key="p" {...PRIORITY[commitment.priority]} />],
          [
            "Due",
            <DueDate
              key="d"
              value={commitment.due_date}
              overdue={commitment.is_overdue}
              today={today}
              closed={isClosed(commitment.status)}
            />,
          ],
          ["Assigned to", <Person key="a" user={commitment.assignee} />],
          [
            "Customer",
            commitment.customer && (
              <Link href={`/customers/${commitment.customer.id}`} className="hover:underline">
                {commitment.customer.name}
              </Link>
            ),
          ],
          [
            "Project",
            commitment.project && (
              <Link href={`/projects/${commitment.project.id}`} className="hover:underline">
                {commitment.project.name}
              </Link>
            ),
          ],
          ["Details", commitment.description],
          ["Completed", commitment.completed_at && formatDateTime(commitment.completed_at)],
        ]}
      />
      <h3 className="border-t px-4 pt-4 text-sm font-medium">History</h3>
      <QueryBoundary query={history} rows={2}>
        {(data) => <ActivityItems items={data.items} />}
      </QueryBoundary>
      <CommitmentDialog open={editing} onOpenChange={setEditing} commitment={commitment} />
      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title="Delete this commitment?"
        description="It is removed from every list and from its project's progress. This cannot be undone."
        confirmLabel="Delete"
        pending={remove.isPending}
        onConfirm={() => remove.mutate()}
      />
    </>
  );
}
