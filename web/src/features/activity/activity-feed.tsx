"use client";

import { History } from "lucide-react";
import { useState } from "react";
import { Pagination } from "@/components/shared/list-controls";
import { EmptyState, QueryBoundary } from "@/components/shared/states";
import { UserAvatar } from "@/components/shared/badges";
import { formatDateTime, timeAgo } from "@/lib/format";
import { COMMITMENT_STATUS, CUSTOMER_STATUS, PRIORITY, PROJECT_STATUS } from "@/lib/labels";
import { useApiList } from "@/services/queries";
import type { Activity, Page } from "@/types/api";

const FIELD_LABELS: Record<string, string> = {
  assigned_user_id: "assignee",
  company_name: "company",
  customer_id: "customer",
  project_id: "project",
  due_date: "due date",
  start_date: "start date",
  members: "team",
};
const VALUE_LABELS: Record<string, { label: string }> = {
  ...CUSTOMER_STATUS,
  ...PROJECT_STATUS,
  ...COMMITMENT_STATUS,
  ...PRIORITY,
};

/** "changed status to Completed" for simple values, "changed notes, team" for the rest. */
export function describeChanges(changes: Activity["changes"]): string {
  return Object.entries(changes)
    .map(([field, { to }]) => {
      const name = FIELD_LABELS[field] ?? field.replaceAll("_", " ");
      const simple = field === "status" || field === "priority" || field.endsWith("date");
      if (!simple || typeof to !== "string") return name;
      return `${name} to ${VALUE_LABELS[to]?.label ?? to}`;
    })
    .join(", ");
}

export function ActivityItems({ items }: { items: Activity[] }) {
  return (
    <ul className="divide-y">
      {items.map((item) => {
        const changes = item.action === "updated" ? describeChanges(item.changes) : "";
        return (
          <li key={item.id} className="flex gap-3 px-4 py-3 text-sm">
            <UserAvatar name={item.actor?.full_name ?? "?"} />
            <div className="min-w-0 flex-1">
              <p className="break-words">
                <span className="font-medium">{item.actor?.full_name ?? "A former member"}</span>{" "}
                {item.action} {item.entity_type}{" "}
                <span className="font-medium">{item.entity_label}</span>
              </p>
              {changes && <p className="text-muted-foreground text-xs">Changed {changes}</p>}
            </div>
            <time
              dateTime={item.created_at}
              title={formatDateTime(item.created_at)}
              className="text-muted-foreground shrink-0 text-xs"
            >
              {timeAgo(item.created_at)}
            </time>
          </li>
        );
      })}
    </ul>
  );
}

export function ActivityFeed({
  filter,
}: {
  filter: { customer_id?: string; project_id?: string };
}) {
  const [page, setPage] = useState(1);
  const query = useApiList<Page<Activity>>("/activity", { ...filter, page });
  return (
    <QueryBoundary query={query} rows={4}>
      {(data) =>
        data.items.length === 0 ? (
          <EmptyState icon={History} title="No activity yet" />
        ) : (
          <>
            <ActivityItems items={data.items} />
            <Pagination
              page={data.page}
              pageSize={data.page_size}
              total={data.total}
              onChange={setPage}
            />
          </>
        )
      }
    </QueryBoundary>
  );
}
