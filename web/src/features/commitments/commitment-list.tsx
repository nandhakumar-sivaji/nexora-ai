"use client";

import { CircleCheckBig } from "lucide-react";
import { useState } from "react";
import { useWorkspace } from "@/components/layout/workspace";
import { FilterSelect, SearchInput } from "@/components/shared/list-controls";
import { PageHeader, Panel } from "@/components/shared/page";
import { EmptyState, QueryBoundary } from "@/components/shared/states";
import { Button } from "@/components/ui/button";
import { CommitmentDialog } from "@/features/commitments/commitment-form";
import { CommitmentSheet } from "@/features/commitments/commitment-sheet";
import { CommitmentTable } from "@/features/commitments/commitment-table";
import { useUrlState } from "@/hooks/use-url-state";
import { COMMITMENT_STATUS, options, PRIORITY } from "@/lib/labels";
import { useAssigneeOptions } from "@/services/members";
import { useApiList } from "@/services/queries";
import type { Commitment, Page } from "@/types/api";

// "Show" mixes due-date groups and closed states, because people think of them as one choice.
const VIEWS = [
  { value: "open", label: "Open" },
  { value: "overdue", label: "Overdue" },
  { value: "upcoming", label: "Next 14 days" },
  { value: "all", label: "All" },
  { value: "completed", label: COMMITMENT_STATUS.completed.label },
  { value: "cancelled", label: COMMITMENT_STATUS.cancelled.label },
];

export function CommitmentList() {
  const { can } = useWorkspace();
  const url = useUrlState();
  const [creating, setCreating] = useState(false);
  const assignees = useAssigneeOptions();
  const view = url.get("view") ?? "open";
  const filters = {
    search: url.get("search"),
    priority: url.get("priority"),
    assigned_user_id: url.get("assignee"),
  };
  const query = useApiList<Page<Commitment>>("/commitments", {
    ...filters,
    due: ["open", "overdue", "upcoming"].includes(view) ? view : undefined,
    status: ["completed", "cancelled"].includes(view) ? view : undefined,
    sort: url.get("sort"),
    page: url.page,
  });
  const filtered = Object.values(filters).some(Boolean) || view !== "open";
  const newButton = can("commitments:create") && (
    <Button onClick={() => setCreating(true)}>New commitment</Button>
  );
  return (
    <>
      <PageHeader title="Commitments" actions={newButton} />
      <div className="mb-3 flex flex-wrap gap-2">
        <SearchInput
          label="Search commitments"
          value={filters.search}
          onChange={(search) => url.set({ search })}
        />
        <FilterSelect
          label="Show"
          value={view}
          onChange={(next) => url.set({ view: next === "open" ? null : next })}
          options={VIEWS}
        />
        <FilterSelect
          label="Priority"
          allLabel="All priorities"
          value={filters.priority}
          onChange={(priority) => url.set({ priority })}
          options={options(PRIORITY)}
        />
        <FilterSelect
          label="Assigned to"
          allLabel="Anyone"
          value={filters.assigned_user_id}
          onChange={(assignee) => url.set({ assignee })}
          options={assignees}
        />
        <FilterSelect
          label="Sort by"
          value={url.get("sort") ?? "due"}
          onChange={(sort) => url.set({ sort: sort === "due" ? null : sort })}
          options={[
            { value: "due", label: "Due date" },
            { value: "priority", label: "Priority" },
            { value: "newest", label: "Newest first" },
          ]}
        />
      </div>
      <Panel>
        <QueryBoundary query={query}>
          {(data) =>
            data.items.length === 0 ? (
              <EmptyState
                icon={CircleCheckBig}
                title={filtered ? "No commitments match" : "Nothing open"}
                description={
                  filtered
                    ? "Try another search or clear a filter."
                    : "When someone agrees to do something, add it here with a due date."
                }
                action={!filtered && newButton}
              />
            ) : (
              <CommitmentTable
                data={data}
                onPage={(page) => url.set({ page: String(page) })}
                onOpen={(open) => url.set({ open })}
              />
            )
          }
        </QueryBoundary>
      </Panel>
      <CommitmentDialog open={creating} onOpenChange={setCreating} />
      <CommitmentSheet id={url.get("open")} onClose={() => url.set({ open: null })} />
    </>
  );
}
