"use client";

import { UsersRound } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useWorkspace } from "@/components/layout/workspace";
import { Person, StatusBadge } from "@/components/shared/badges";
import { FilterSelect, Pagination, SearchInput } from "@/components/shared/list-controls";
import { PageHeader, Panel } from "@/components/shared/page";
import { EmptyState, QueryBoundary } from "@/components/shared/states";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { CustomerDialog, NewCustomerButton } from "@/features/customers/customer-form";
import { useUrlState } from "@/hooks/use-url-state";
import { formatDate } from "@/lib/format";
import { CUSTOMER_STATUS, options } from "@/lib/labels";
import { useAssigneeOptions } from "@/services/members";
import { useApiList } from "@/services/queries";
import type { Customer, Page } from "@/types/api";

export function CustomerList() {
  const { can } = useWorkspace();
  const router = useRouter();
  const url = useUrlState();
  const [creating, setCreating] = useState(false);
  const assignees = useAssigneeOptions();
  const filters = {
    search: url.get("search"),
    status: url.get("status"),
    assigned_user_id: url.get("assignee"),
    archived: url.get("view") === "archived",
  };
  const query = useApiList<Page<Customer>>("/customers", {
    ...filters,
    sort: url.get("sort"),
    page: url.page,
  });
  const filtered = Object.values(filters).some(Boolean);
  const canCreate = can("customers:write");

  return (
    <>
      <PageHeader
        title="Customers"
        actions={canCreate && <NewCustomerButton onClick={() => setCreating(true)} />}
      />
      <div className="mb-3 flex flex-wrap gap-2">
        <SearchInput
          label="Search customers"
          value={filters.search}
          onChange={(search) => url.set({ search })}
        />
        <FilterSelect
          label="Status"
          allLabel="All statuses"
          value={filters.status}
          onChange={(status) => url.set({ status })}
          options={options(CUSTOMER_STATUS)}
        />
        <FilterSelect
          label="Assigned to"
          allLabel="Anyone"
          value={filters.assigned_user_id}
          onChange={(assignee) => url.set({ assignee })}
          options={assignees}
        />
        <FilterSelect
          label="Show"
          value={filters.archived ? "archived" : "current"}
          onChange={(view) => url.set({ view: view === "archived" ? view : null })}
          options={[
            { value: "current", label: "Current" },
            { value: "archived", label: "Archived" },
          ]}
        />
        <FilterSelect
          label="Sort by"
          value={url.get("sort") ?? "newest"}
          onChange={(sort) => url.set({ sort: sort === "newest" ? null : sort })}
          options={[
            { value: "newest", label: "Newest first" },
            { value: "name", label: "Name" },
            { value: "updated", label: "Recently changed" },
          ]}
        />
      </div>
      <Panel>
        <QueryBoundary query={query}>
          {(data) =>
            data.items.length === 0 ? (
              <EmptyState
                icon={UsersRound}
                title={filtered ? "No customers match" : "No customers yet"}
                description={
                  filtered
                    ? "Try another search or clear a filter."
                    : "Add the people and companies you work for."
                }
                action={
                  !filtered && canCreate && <NewCustomerButton onClick={() => setCreating(true)} />
                }
              />
            ) : (
              <>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Name</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="hidden md:table-cell">Email</TableHead>
                      <TableHead className="hidden sm:table-cell">Assigned to</TableHead>
                      <TableHead className="hidden lg:table-cell">Added</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {data.items.map((customer) => (
                      <TableRow key={customer.id} className="relative">
                        <TableCell className="max-w-56 whitespace-normal">
                          <Link
                            href={`/customers/${customer.id}`}
                            className="font-medium after:absolute after:inset-0 hover:underline"
                          >
                            {customer.name}
                          </Link>
                          {customer.company_name && (
                            <p className="text-muted-foreground text-xs">{customer.company_name}</p>
                          )}
                        </TableCell>
                        <TableCell>
                          <StatusBadge {...CUSTOMER_STATUS[customer.status]} />
                        </TableCell>
                        <TableCell className="text-muted-foreground hidden max-w-56 truncate md:table-cell">
                          {customer.email ?? "–"}
                        </TableCell>
                        <TableCell className="hidden sm:table-cell">
                          <Person user={customer.assignee} />
                        </TableCell>
                        <TableCell className="text-muted-foreground hidden lg:table-cell">
                          {formatDate(customer.created_at)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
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
      <CustomerDialog
        open={creating}
        onOpenChange={setCreating}
        onSaved={(customer) => router.push(`/customers/${customer.id}`)}
      />
    </>
  );
}
