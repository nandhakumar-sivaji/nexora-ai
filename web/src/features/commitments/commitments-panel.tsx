"use client";

import { CircleCheckBig } from "lucide-react";
import { useState } from "react";
import { useWorkspace } from "@/components/layout/workspace";
import { Panel } from "@/components/shared/page";
import { EmptyState, QueryBoundary } from "@/components/shared/states";
import { Button } from "@/components/ui/button";
import { CommitmentDialog } from "@/features/commitments/commitment-form";
import { CommitmentSheet } from "@/features/commitments/commitment-sheet";
import { CommitmentTable } from "@/features/commitments/commitment-table";
import { useApiList } from "@/services/queries";
import type { Commitment, NamedRef, Page } from "@/types/api";

/** The commitments of one project, or of one customer. */
export function CommitmentsPanel({
  customer,
  project,
}: {
  customer?: NamedRef;
  project?: NamedRef;
}) {
  const { can } = useWorkspace();
  const [page, setPage] = useState(1);
  const [creating, setCreating] = useState(false);
  const [openId, setOpenId] = useState<string>();
  const filter = project ? { project_id: project.id } : { customer_id: customer?.id };
  const query = useApiList<Page<Commitment>>("/commitments", { ...filter, page });
  return (
    <Panel
      title="Commitments"
      action={
        can("commitments:create") && (
          <Button size="sm" variant="outline" onClick={() => setCreating(true)}>
            New commitment
          </Button>
        )
      }
    >
      <QueryBoundary query={query} rows={3}>
        {(data) =>
          data.items.length === 0 ? (
            <EmptyState icon={CircleCheckBig} title="No commitments here yet" />
          ) : (
            <CommitmentTable data={data} onPage={setPage} onOpen={setOpenId} />
          )
        }
      </QueryBoundary>
      <CommitmentDialog
        open={creating}
        onOpenChange={setCreating}
        customer={customer}
        project={project}
      />
      <CommitmentSheet id={openId} onClose={() => setOpenId(undefined)} />
    </Panel>
  );
}
