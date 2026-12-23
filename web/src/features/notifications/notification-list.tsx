"use client";

import { cn } from "cn";
import { Bell, CalendarClock, CircleAlert, UserRoundPlus } from "lucide-react";
import Link from "next/link";
import { FilterSelect, Pagination } from "@/components/shared/list-controls";
import { PageHeader, Panel } from "@/components/shared/page";
import { EmptyState, QueryBoundary } from "@/components/shared/states";
import { Button } from "@/components/ui/button";
import { useUrlState } from "@/hooks/use-url-state";
import { formatDateTime, timeAgo } from "@/lib/format";
import { entityHref } from "@/lib/labels";
import { useApiList, useApiMutation } from "@/services/queries";
import type { Notification, Page } from "@/types/api";

const ICONS = { assignment: UserRoundPlus, due_soon: CalendarClock, overdue: CircleAlert };

export function NotificationList() {
  const url = useUrlState();
  const unreadOnly = url.get("show") === "unread";
  const query = useApiList<Page<Notification>>("/notifications", {
    unread: unreadOnly,
    page: url.page,
  });
  const readAll = useApiMutation((api) => api.post("/notifications/read-all"));
  const setRead = useApiMutation<{ id: string; read: boolean }>((api, { id, read }) =>
    api.post(`/notifications/${id}/${read ? "read" : "unread"}`),
  );
  return (
    <>
      <PageHeader
        title="Notifications"
        actions={
          <>
            <FilterSelect
              label="Show"
              value={unreadOnly ? "unread" : "all"}
              onChange={(show) => url.set({ show: show === "unread" ? show : null })}
              options={[
                { value: "all", label: "All" },
                { value: "unread", label: "Unread" },
              ]}
            />
            <Button
              variant="outline"
              disabled={readAll.isPending || !query.data?.items.some((item) => !item.read_at)}
              onClick={() => readAll.mutate()}
            >
              Mark all as read
            </Button>
          </>
        }
      />
      <Panel>
        <QueryBoundary query={query}>
          {(data) =>
            data.items.length === 0 ? (
              <EmptyState
                icon={Bell}
                title={unreadOnly ? "Nothing unread" : "No notifications yet"}
                description="You are told when work is assigned to you, is due soon or is overdue."
              />
            ) : (
              <>
                <ul className="divide-y">
                  {data.items.map((item) => {
                    const Icon = ICONS[item.kind];
                    const unread = !item.read_at;
                    return (
                      <li key={item.id} className="flex items-center gap-3 px-4 py-3 text-sm">
                        <Icon
                          aria-hidden
                          className={cn(
                            "size-4 shrink-0",
                            item.kind === "overdue" ? "text-destructive" : "text-muted-foreground",
                          )}
                        />
                        <div className="min-w-0 flex-1">
                          <Link
                            href={entityHref(item.entity_type, item.entity_id)}
                            onClick={() => unread && setRead.mutate({ id: item.id, read: true })}
                            className={cn("break-words hover:underline", unread && "font-medium")}
                          >
                            {unread && <span className="sr-only">Unread: </span>}
                            {item.title}
                          </Link>
                          <time
                            dateTime={item.created_at}
                            title={formatDateTime(item.created_at)}
                            className="text-muted-foreground block text-xs"
                          >
                            {timeAgo(item.created_at)}
                          </time>
                        </div>
                        {unread && (
                          <span className="bg-primary size-2 shrink-0 rounded-full" aria-hidden />
                        )}
                        <Button
                          variant="ghost"
                          size="sm"
                          className="shrink-0"
                          disabled={setRead.isPending}
                          onClick={() => setRead.mutate({ id: item.id, read: unread })}
                        >
                          {unread ? "Mark read" : "Mark unread"}
                        </Button>
                      </li>
                    );
                  })}
                </ul>
                <Pagination
                  page={data.page}
                  pageSize={data.page_size}
                  total={data.total}
                  onChange={(page) => url.set({ page: String(page) })}
                />
              </>
            )
          }
        </QueryBoundary>
      </Panel>
    </>
  );
}
