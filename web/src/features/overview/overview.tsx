"use client";

import { cn } from "cn";
import { CalendarCheck, FolderKanban, History } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { useWorkspace } from "@/components/layout/workspace";
import { DueDate } from "@/components/shared/badges";
import { PageHeader, Panel } from "@/components/shared/page";
import { EmptyState, ErrorState } from "@/components/shared/states";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { ActivityItems } from "@/features/activity/activity-feed";
import { CommitmentDialog } from "@/features/commitments/commitment-form";
import { CompleteCheckbox } from "@/features/commitments/commitment-table";
import { CustomerDialog } from "@/features/customers/customer-form";
import { BarList } from "@/features/overview/bar-list";
import { ProjectProgress } from "@/features/projects/project-table";
import { formatDate } from "@/lib/format";
import { PRIORITY, PROJECT_STATUS } from "@/lib/labels";
import { useApiQuery } from "@/services/queries";
import type { Commitment, Dashboard, Project } from "@/types/api";

export function Overview() {
  const { user, organization, today, can } = useWorkspace();
  const [creating, setCreating] = useState<"commitment" | "customer">();
  const query = useApiQuery<Dashboard>("/dashboard");
  return (
    <>
      <PageHeader
        title={`Welcome, ${user.full_name.split(" ")[0]}`}
        description={`${organization.name}, ${formatDate(today)}`}
        actions={
          <>
            {can("customers:write") && (
              <Button variant="outline" onClick={() => setCreating("customer")}>
                New customer
              </Button>
            )}
            {can("commitments:create") && (
              <Button onClick={() => setCreating("commitment")}>New commitment</Button>
            )}
          </>
        }
      />
      {query.data ? (
        <Content data={query.data} />
      ) : query.error ? (
        <Panel>
          <ErrorState error={query.error} onRetry={() => query.refetch()} />
        </Panel>
      ) : (
        <Loading />
      )}
      <CommitmentDialog
        open={creating === "commitment"}
        onOpenChange={(open) => !open && setCreating(undefined)}
      />
      <CustomerDialog
        open={creating === "customer"}
        onOpenChange={(open) => !open && setCreating(undefined)}
      />
    </>
  );
}

function Loading() {
  return (
    <div role="status" aria-label="Loading" className="grid gap-6">
      <Skeleton className="h-24 rounded-xl" />
      <div className="grid gap-6 lg:grid-cols-2">
        <Skeleton className="h-64 rounded-xl" />
        <Skeleton className="h-64 rounded-xl" />
      </div>
    </div>
  );
}

function Content({ data }: { data: Dashboard }) {
  const { metrics } = data;
  const due = [...data.overdue, ...data.upcoming];
  return (
    <div className="grid gap-6">
      <dl className="bg-border grid grid-cols-2 gap-px overflow-hidden rounded-xl border shadow-xs sm:grid-cols-3 xl:grid-cols-6">
        <Metric
          label="Overdue commitments"
          value={metrics.overdue_commitments}
          href="/commitments?view=overdue"
          alert
        />
        <Metric label="Open commitments" value={metrics.pending_commitments} href="/commitments" />
        <Metric label="Active projects" value={metrics.active_projects} href="/projects" />
        <Metric
          label="Completed projects"
          value={metrics.completed_projects}
          href="/projects?status=completed"
        />
        <Metric label="Customers" value={metrics.customers} href="/customers" />
        <Metric label="Documents" value={metrics.documents} href="/documents" />
      </dl>
      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title="Due soon and overdue" action={<ViewAll href="/commitments" />}>
          {due.length === 0 ? (
            <EmptyState
              icon={CalendarCheck}
              title="Nothing due"
              description="No open commitment is late or due in the next 14 days."
            />
          ) : (
            <ul className="divide-y">
              {due.map((commitment) => (
                <DueRow key={commitment.id} commitment={commitment} />
              ))}
            </ul>
          )}
        </Panel>
        <Panel title="Active projects" action={<ViewAll href="/projects" />}>
          {data.active_projects.length === 0 ? (
            <EmptyState icon={FolderKanban} title="No active projects" />
          ) : (
            <ul className="divide-y">
              {data.active_projects.map((project) => (
                <ProjectRow key={project.id} project={project} />
              ))}
            </ul>
          )}
        </Panel>
        <Panel title="Projects by status">
          <BarList
            label="Projects by status"
            bars={data.projects_by_status.map(({ key, count }) => ({
              key,
              count,
              label: PROJECT_STATUS[key].label,
              href: `/projects?status=${key}`,
            }))}
          />
        </Panel>
        <Panel title="Open commitments by priority">
          <BarList
            label="Open commitments by priority"
            bars={data.commitments_by_priority
              .map(({ key, count }) => ({
                key,
                count,
                label: PRIORITY[key].label,
                href: `/commitments?priority=${key}`,
              }))
              .reverse()}
          />
        </Panel>
      </div>
      <Panel title="Recent activity">
        {data.recent_activity.length === 0 ? (
          <EmptyState icon={History} title="No activity yet" />
        ) : (
          <ActivityItems items={data.recent_activity} />
        )}
      </Panel>
    </div>
  );
}

function ViewAll({ href }: { href: string }) {
  return (
    <Button asChild variant="ghost" size="sm">
      <Link href={href}>View all</Link>
    </Button>
  );
}

function Metric({
  label,
  value,
  href,
  alert,
}: {
  label: string;
  value: number;
  href: string;
  alert?: boolean;
}) {
  return (
    <div className="bg-card hover:bg-accent relative p-4">
      <dt className="text-muted-foreground text-xs">
        <Link href={href} className="after:absolute after:inset-0">
          {label}
        </Link>
      </dt>
      <dd className={cn("mt-1 text-2xl font-semibold", alert && value > 0 && "text-destructive")}>
        {value.toLocaleString("en")}
      </dd>
    </div>
  );
}

function DueRow({ commitment }: { commitment: Commitment }) {
  const { today } = useWorkspace();
  const context = commitment.customer?.name ?? commitment.project?.name;
  return (
    <li className="hover:bg-accent/50 relative flex items-center gap-3 px-4 py-3 text-sm">
      <CompleteCheckbox commitment={commitment} />
      <div className="min-w-0 flex-1">
        <Link
          href={`/commitments?open=${commitment.id}`}
          className="font-medium break-words after:absolute after:inset-0"
        >
          {commitment.title}
        </Link>
        {context && <p className="text-muted-foreground truncate text-xs">{context}</p>}
      </div>
      <DueDate value={commitment.due_date} overdue={commitment.is_overdue} today={today} />
    </li>
  );
}

function ProjectRow({ project }: { project: Project }) {
  const { today } = useWorkspace();
  return (
    <li className="hover:bg-accent/50 relative flex items-center gap-4 px-4 py-3 text-sm">
      <div className="min-w-0 flex-1">
        <Link
          href={`/projects/${project.id}`}
          className="font-medium break-words after:absolute after:inset-0"
        >
          {project.name}
        </Link>
        {project.customer && (
          <p className="text-muted-foreground truncate text-xs">{project.customer.name}</p>
        )}
      </div>
      <div className="hidden w-32 sm:block">
        <ProjectProgress project={project} />
      </div>
      <DueDate value={project.deadline} overdue={project.is_overdue} today={today} />
    </li>
  );
}
