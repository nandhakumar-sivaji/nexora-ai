"use client";

import { FolderKanban } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useWorkspace } from "@/components/layout/workspace";
import { FilterSelect, SearchInput } from "@/components/shared/list-controls";
import { PageHeader, Panel } from "@/components/shared/page";
import { EmptyState, QueryBoundary } from "@/components/shared/states";
import { Button } from "@/components/ui/button";
import { ProjectDialog } from "@/features/projects/project-form";
import { ProjectTable } from "@/features/projects/project-table";
import { useUrlState } from "@/hooks/use-url-state";
import { options, PROJECT_STATUS } from "@/lib/labels";
import { useApiList } from "@/services/queries";
import type { Page, Project } from "@/types/api";

export function ProjectList() {
  const { can } = useWorkspace();
  const router = useRouter();
  const url = useUrlState();
  const [creating, setCreating] = useState(false);
  const view = url.get("view") ?? "current";
  const filters = {
    search: url.get("search"),
    status: url.get("status"),
    overdue: view === "overdue",
    archived: view === "archived",
  };
  const query = useApiList<Page<Project>>("/projects", {
    ...filters,
    sort: url.get("sort"),
    page: url.page,
  });
  const filtered = Object.values(filters).some(Boolean);
  const newButton = can("projects:write") && (
    <Button onClick={() => setCreating(true)}>New project</Button>
  );
  return (
    <>
      <PageHeader title="Projects" actions={newButton} />
      <div className="mb-3 flex flex-wrap gap-2">
        <SearchInput
          label="Search projects"
          value={filters.search}
          onChange={(search) => url.set({ search })}
        />
        <FilterSelect
          label="Status"
          allLabel="All statuses"
          value={filters.status}
          onChange={(status) => url.set({ status })}
          options={options(PROJECT_STATUS)}
        />
        <FilterSelect
          label="Show"
          value={view}
          onChange={(next) => url.set({ view: next === "current" ? null : next })}
          options={[
            { value: "current", label: "Current" },
            { value: "overdue", label: "Overdue" },
            { value: "archived", label: "Archived" },
          ]}
        />
        <FilterSelect
          label="Sort by"
          value={url.get("sort") ?? "newest"}
          onChange={(sort) => url.set({ sort: sort === "newest" ? null : sort })}
          options={[
            { value: "newest", label: "Newest first" },
            { value: "deadline", label: "Deadline" },
            { value: "name", label: "Name" },
          ]}
        />
      </div>
      <Panel>
        <QueryBoundary query={query}>
          {(data) =>
            data.items.length === 0 ? (
              <EmptyState
                icon={FolderKanban}
                title={filtered ? "No projects match" : "No projects yet"}
                description={
                  filtered
                    ? "Try another search or clear a filter."
                    : "Group commitments, documents and people around one piece of work."
                }
                action={!filtered && newButton}
              />
            ) : (
              <ProjectTable data={data} onPage={(page) => url.set({ page: String(page) })} />
            )
          }
        </QueryBoundary>
      </Panel>
      <ProjectDialog
        open={creating}
        onOpenChange={setCreating}
        onSaved={(project) => router.push(`/projects/${project.id}`)}
      />
    </>
  );
}
