"use client";

import { FileText } from "lucide-react";
import { useState } from "react";
import { useWorkspace } from "@/components/layout/workspace";
import { FilterSelect, SearchInput } from "@/components/shared/list-controls";
import { PageHeader, Panel } from "@/components/shared/page";
import { EmptyState, QueryBoundary } from "@/components/shared/states";
import { Button } from "@/components/ui/button";
import { DocumentSheet } from "@/features/documents/document-sheet";
import { DocumentTable } from "@/features/documents/document-table";
import { UploadDialog } from "@/features/documents/upload-dialog";
import { useUrlState } from "@/hooks/use-url-state";
import { DOCUMENT_TYPE } from "@/lib/labels";
import { useApiList } from "@/services/queries";
import type { BusinessDocument, Page } from "@/types/api";

export function DocumentList() {
  const { can } = useWorkspace();
  const url = useUrlState();
  const [uploading, setUploading] = useState(false);
  const filters = { search: url.get("search"), file_type: url.get("type") };
  const query = useApiList<Page<BusinessDocument>>("/documents", { ...filters, page: url.page });
  const filtered = Object.values(filters).some(Boolean);
  const uploadButton = can("documents:upload") && (
    <Button onClick={() => setUploading(true)}>Upload document</Button>
  );
  return (
    <>
      <PageHeader title="Documents" actions={uploadButton} />
      <div className="mb-3 flex flex-wrap gap-2">
        <SearchInput
          label="Search titles and file names"
          value={filters.search}
          onChange={(search) => url.set({ search })}
        />
        <FilterSelect
          label="Type"
          allLabel="All types"
          value={filters.file_type}
          onChange={(type) => url.set({ type })}
          options={Object.entries(DOCUMENT_TYPE).map(([value, label]) => ({ value, label }))}
        />
      </div>
      <Panel>
        <QueryBoundary query={query}>
          {(data) =>
            data.items.length === 0 ? (
              <EmptyState
                icon={FileText}
                title={filtered ? "No documents match" : "No documents yet"}
                description={
                  filtered
                    ? "Try another search or clear a filter."
                    : "Keep agreements, briefs and notes next to the customer they belong to."
                }
                action={!filtered && uploadButton}
              />
            ) : (
              <DocumentTable
                data={data}
                onPage={(page) => url.set({ page: String(page) })}
                onOpen={(open) => url.set({ open })}
              />
            )
          }
        </QueryBoundary>
      </Panel>
      <UploadDialog open={uploading} onOpenChange={setUploading} />
      <DocumentSheet id={url.get("open")} onClose={() => url.set({ open: null })} />
    </>
  );
}
