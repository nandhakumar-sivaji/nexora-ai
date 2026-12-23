"use client";

import Link from "next/link";
import { useWorkspace } from "@/components/layout/workspace";
import { DueDate, PeopleStack, ProgressBar, StatusBadge } from "@/components/shared/badges";
import { Pagination } from "@/components/shared/list-controls";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { percent } from "@/lib/format";
import { isClosed, PROJECT_STATUS } from "@/lib/labels";
import type { Page, Project } from "@/types/api";

export function ProjectProgress({ project }: { project: Project }) {
  if (project.commitments_total === 0) {
    return <span className="text-muted-foreground text-xs">No commitments</span>;
  }
  const value = percent(project.commitments_completed, project.commitments_total);
  return (
    <div className="flex items-center gap-2">
      <ProgressBar value={value} label={`Progress of ${project.name}`} />
      <span className="text-muted-foreground shrink-0 text-xs tabular-nums">
        {project.commitments_completed}/{project.commitments_total}
      </span>
    </div>
  );
}

export function ProjectTable({
  data,
  onPage,
  hideCustomer,
}: {
  data: Page<Project>;
  onPage: (page: number) => void;
  hideCustomer?: boolean;
}) {
  const { today } = useWorkspace();
  return (
    <>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Name</TableHead>
            <TableHead>Status</TableHead>
            <TableHead className="hidden w-44 md:table-cell">Progress</TableHead>
            <TableHead className="hidden sm:table-cell">Deadline</TableHead>
            <TableHead className="hidden lg:table-cell">Team</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {data.items.map((project) => (
            <TableRow key={project.id} className="relative">
              <TableCell className="max-w-56 whitespace-normal">
                <Link
                  href={`/projects/${project.id}`}
                  className="font-medium after:absolute after:inset-0 hover:underline"
                >
                  {project.name}
                </Link>
                {!hideCustomer && project.customer && (
                  <p className="text-muted-foreground text-xs">{project.customer.name}</p>
                )}
              </TableCell>
              <TableCell>
                <StatusBadge {...PROJECT_STATUS[project.status]} />
              </TableCell>
              <TableCell className="hidden md:table-cell">
                <ProjectProgress project={project} />
              </TableCell>
              <TableCell className="hidden sm:table-cell">
                <DueDate
                  value={project.deadline}
                  overdue={project.is_overdue}
                  today={today}
                  closed={isClosed(project.status)}
                />
              </TableCell>
              <TableCell className="hidden lg:table-cell">
                <PeopleStack people={project.members} />
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      <Pagination page={data.page} pageSize={data.page_size} total={data.total} onChange={onPage} />
    </>
  );
}
