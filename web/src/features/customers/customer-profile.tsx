"use client";

import { MoreHorizontal } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useWorkspace } from "@/components/layout/workspace";
import { Person, StatusBadge } from "@/components/shared/badges";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { Details, PageHeader, Panel } from "@/components/shared/page";
import { QueryBoundary } from "@/components/shared/states";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ActivityFeed } from "@/features/activity/activity-feed";
import { CommitmentsPanel } from "@/features/commitments/commitments-panel";
import { CustomerDialog } from "@/features/customers/customer-form";
import { DocumentsPanel } from "@/features/documents/documents-panel";
import { ProjectsPanel } from "@/features/projects/projects-panel";
import { useUrlState } from "@/hooks/use-url-state";
import { formatDateTime } from "@/lib/format";
import { CUSTOMER_STATUS } from "@/lib/labels";
import { useApiMutation, useApiQuery } from "@/services/queries";
import type { Customer } from "@/types/api";

export function CustomerProfile({ id }: { id: string }) {
  const query = useApiQuery<Customer>(`/customers/${id}`);
  return (
    <QueryBoundary query={query}>{(customer) => <Profile customer={customer} />}</QueryBoundary>
  );
}

function Profile({ customer }: { customer: Customer }) {
  const { can } = useWorkspace();
  const router = useRouter();
  const url = useUrlState();
  const [editing, setEditing] = useState(false);
  const [confirming, setConfirming] = useState<"archive" | "delete" | null>(null);
  const archived = customer.archived_at !== null;
  const path = `/customers/${customer.id}`;
  const archive = useApiMutation<void, Customer>((api) => api.post(`${path}/archive`), {
    success: "Customer archived",
    onSuccess: () => setConfirming(null),
  });
  const restore = useApiMutation<void, Customer>((api) => api.post(`${path}/restore`), {
    success: "Customer restored",
  });
  const remove = useApiMutation((api) => api.delete(path), {
    success: "Customer deleted",
    deletes: path,
    onSuccess: () => router.replace("/customers"),
  });
  const link = { id: customer.id, name: customer.name };

  return (
    <>
      <PageHeader
        title={customer.name}
        description={
          <span className="flex flex-wrap items-center gap-2">
            {customer.company_name}
            <StatusBadge {...CUSTOMER_STATUS[customer.status]} />
            {archived && <StatusBadge label="Archived" tone="neutral" />}
          </span>
        }
        actions={
          can("customers:write") && (
            <>
              <Button variant="outline" onClick={() => setEditing(true)}>
                Edit
              </Button>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="outline" size="icon" aria-label="More actions">
                    <MoreHorizontal />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  {archived ? (
                    <DropdownMenuItem onSelect={() => restore.mutate()}>Restore</DropdownMenuItem>
                  ) : (
                    <DropdownMenuItem onSelect={() => setConfirming("archive")}>
                      Archive
                    </DropdownMenuItem>
                  )}
                  {can("customers:delete") && (
                    <DropdownMenuItem
                      variant="destructive"
                      onSelect={() => setConfirming("delete")}
                    >
                      Delete
                    </DropdownMenuItem>
                  )}
                </DropdownMenuContent>
              </DropdownMenu>
            </>
          )
        }
      />
      <Tabs
        value={url.get("tab") ?? "details"}
        onValueChange={(tab) => url.set({ tab: tab === "details" ? null : tab })}
      >
        <div className="overflow-x-auto pb-1">
          <TabsList>
            <TabsTrigger value="details">Details</TabsTrigger>
            <TabsTrigger value="projects">Projects</TabsTrigger>
            <TabsTrigger value="commitments">Commitments</TabsTrigger>
            <TabsTrigger value="documents">Documents</TabsTrigger>
            <TabsTrigger value="activity">Activity</TabsTrigger>
          </TabsList>
        </div>
        <TabsContent value="details">
          <Panel>
            <Details
              items={[
                [
                  "Email",
                  customer.email && (
                    <a href={`mailto:${customer.email}`} className="hover:underline">
                      {customer.email}
                    </a>
                  ),
                ],
                [
                  "Phone",
                  customer.phone && (
                    <a href={`tel:${customer.phone}`} className="hover:underline">
                      {customer.phone}
                    </a>
                  ),
                ],
                ["Industry", customer.industry],
                ["Assigned to", <Person key="assignee" user={customer.assignee} />],
                ["Address", customer.address],
                ["Notes", customer.notes],
                ["Created", formatDateTime(customer.created_at)],
                ["Last changed", formatDateTime(customer.updated_at)],
              ]}
            />
          </Panel>
        </TabsContent>
        <TabsContent value="projects">
          <ProjectsPanel customer={link} />
        </TabsContent>
        <TabsContent value="commitments">
          <CommitmentsPanel customer={link} />
        </TabsContent>
        <TabsContent value="documents">
          <DocumentsPanel customer={link} />
        </TabsContent>
        <TabsContent value="activity">
          <Panel>
            <ActivityFeed filter={{ customer_id: customer.id }} />
          </Panel>
        </TabsContent>
      </Tabs>

      <CustomerDialog open={editing} onOpenChange={setEditing} customer={customer} />
      <ConfirmDialog
        open={confirming === "archive"}
        onOpenChange={(open) => !open && setConfirming(null)}
        title={`Archive ${customer.name}?`}
        description="It disappears from lists. Its projects, commitments and documents stay, and you can restore it at any time."
        confirmLabel="Archive"
        pending={archive.isPending}
        onConfirm={() => archive.mutate()}
      />
      <ConfirmDialog
        open={confirming === "delete"}
        onOpenChange={(open) => !open && setConfirming(null)}
        title={`Delete ${customer.name}?`}
        description="This cannot be undone. Customers with projects, commitments or documents can only be archived."
        confirmLabel="Delete"
        pending={remove.isPending}
        onConfirm={() => remove.mutate()}
      />
    </>
  );
}
