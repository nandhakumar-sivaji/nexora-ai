"use client";

import { FolderKanban } from "lucide-react";
import { useState } from "react";
import { useWorkspace } from "@/components/layout/workspace";
import { Panel } from "@/components/shared/page";
import { EmptyState, QueryBoundary } from "@/components/shared/states";
import { Button } from "@/components/ui/button";
import { ProjectDialog } from "@/features/projects/project-form";
import { ProjectTable } from "@/features/projects/project-table";
import { useApiList } from "@/services/queries";
import type { NamedRef, Page, Project } from "@/types/api";

/** The projects of one customer. */
export function ProjectsPanel({ customer }: { customer: NamedRef }) {
  const { can } = useWorkspace();
  const [page, setPage] = useState(1);
  const [creating, setCreating] = useState(false);
  const query = useApiList<Page<Project>>("/projects", { customer_id: customer.id, page });
  return (
    <Panel
      title="Projects"
      action={
        can("projects:write") && (
          <Button size="sm" variant="outline" onClick={() => setCreating(true)}>
            New project
          </Button>
        )
      }
    >
      <QueryBoundary query={query} rows={3}>
        {(data) =>
          data.items.length === 0 ? (
            <EmptyState icon={FolderKanban} title="No projects for this customer" />
          ) : (
            <ProjectTable data={data} onPage={setPage} hideCustomer />
          )
        }
      </QueryBoundary>
      <ProjectDialog open={creating} onOpenChange={setCreating} customer={customer} />
    </Panel>
  );
}
