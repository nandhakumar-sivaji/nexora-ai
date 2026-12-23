"use client";

import Link from "next/link";
import { useState } from "react";
import { useWorkspace } from "@/components/layout/workspace";
import { DueDate, Person, StatusBadge } from "@/components/shared/badges";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { Details, PageHeader, Panel } from "@/components/shared/page";
import { QueryBoundary } from "@/components/shared/states";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ActivityFeed } from "@/features/activity/activity-feed";
import { CommitmentsPanel } from "@/features/commitments/commitments-panel";
import { DocumentsPanel } from "@/features/documents/documents-panel";
import { ProjectDialog } from "@/features/projects/project-form";
import { ProjectProgress } from "@/features/projects/project-table";
import { useUrlState } from "@/hooks/use-url-state";
import { formatDate, formatDateTime } from "@/lib/format";
import { isClosed, PROJECT_STATUS } from "@/lib/labels";
import { useApiMutation, useApiQuery } from "@/services/queries";
import type { Project } from "@/types/api";

export function ProjectDetail({ id }: { id: string }) {
  const query = useApiQuery<Project>(`/projects/${id}`);
  return <QueryBoundary query={query}>{(project) => <Detail project={project} />}</QueryBoundary>;
}

function Detail({ project }: { project: Project }) {
  const { can, today } = useWorkspace();
  const url = useUrlState();
  const [editing, setEditing] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const archived = project.archived_at !== null;
  const archive = useApiMutation<void, Project>(
    (api) => api.post(`/projects/${project.id}/archive`),
    { success: "Project archived", onSuccess: () => setConfirming(false) },
  );
  const restore = useApiMutation<void, Project>(
    (api) => api.post(`/projects/${project.id}/restore`),
    { success: "Project restored" },
  );
  const link = { id: project.id, name: project.name };

  return (
    <>
      <PageHeader
        title={project.name}
        description={
          <span className="flex flex-wrap items-center gap-2">
            {project.customer && (
              <Link href={`/customers/${project.customer.id}`} className="hover:underline">
                {project.customer.name}
              </Link>
            )}
            <StatusBadge {...PROJECT_STATUS[project.status]} />
            {archived && <StatusBadge label="Archived" tone="neutral" />}
          </span>
        }
        actions={
          can("projects:write") && (
            <>
              <Button variant="outline" onClick={() => setEditing(true)}>
                Edit
              </Button>
              {archived ? (
                <Button
                  variant="outline"
                  disabled={restore.isPending}
                  onClick={() => restore.mutate()}
                >
                  Restore
                </Button>
              ) : (
                <Button variant="outline" onClick={() => setConfirming(true)}>
                  Archive
                </Button>
              )}
            </>
          )
        }
      />
      <Tabs
        value={url.get("tab") ?? "commitments"}
        onValueChange={(tab) => url.set({ tab: tab === "commitments" ? null : tab })}
      >
        <div className="overflow-x-auto pb-1">
          <TabsList>
            <TabsTrigger value="commitments">Commitments</TabsTrigger>
            <TabsTrigger value="details">Details</TabsTrigger>
            <TabsTrigger value="documents">Documents</TabsTrigger>
            <TabsTrigger value="activity">Activity</TabsTrigger>
          </TabsList>
        </div>
        <TabsContent value="commitments">
          <CommitmentsPanel project={link} customer={project.customer ?? undefined} />
        </TabsContent>
        <TabsContent value="details">
          <Panel>
            <Details
              items={[
                ["Description", project.description],
                ["Progress", <ProjectProgress key="progress" project={project} />],
                [
                  "Deadline",
                  <DueDate
                    key="deadline"
                    value={project.deadline}
                    overdue={project.is_overdue}
                    today={today}
                    closed={isClosed(project.status)}
                  />,
                ],
                ["Start date", formatDate(project.start_date)],
                [
                  "Team",
                  project.members.length > 0 && (
                    <span className="grid gap-1.5">
                      {project.members.map((member) => (
                        <Person key={member.id} user={member} />
                      ))}
                    </span>
                  ),
                ],
                ["Completed", project.completed_at && formatDateTime(project.completed_at)],
                ["Created", formatDateTime(project.created_at)],
                ["Last changed", formatDateTime(project.updated_at)],
              ]}
            />
          </Panel>
        </TabsContent>
        <TabsContent value="documents">
          <DocumentsPanel project={link} customer={project.customer ?? undefined} />
        </TabsContent>
        <TabsContent value="activity">
          <Panel>
            <ActivityFeed filter={{ project_id: project.id }} />
          </Panel>
        </TabsContent>
      </Tabs>
      <ProjectDialog open={editing} onOpenChange={setEditing} project={project} />
      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title={`Archive ${project.name}?`}
        description="It disappears from lists and the dashboard. Its commitments and documents stay, and you can restore it at any time."
        confirmLabel="Archive"
        pending={archive.isPending}
        onConfirm={() => archive.mutate()}
      />
    </>
  );
}
