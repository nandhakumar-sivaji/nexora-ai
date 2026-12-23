"use client";

import { FileText } from "lucide-react";
import { useState } from "react";
import { useWorkspace } from "@/components/layout/workspace";
import { Panel } from "@/components/shared/page";
import { EmptyState, QueryBoundary } from "@/components/shared/states";
import { Button } from "@/components/ui/button";
import { DocumentSheet } from "@/features/documents/document-sheet";
import { DocumentTable } from "@/features/documents/document-table";
import { UploadDialog } from "@/features/documents/upload-dialog";
import { useApiList } from "@/services/queries";
import type { BusinessDocument, NamedRef, Page } from "@/types/api";

/** The documents of one project, or of one customer. */
export function DocumentsPanel({ customer, project }: { customer?: NamedRef; project?: NamedRef }) {
  const { can } = useWorkspace();
  const [page, setPage] = useState(1);
  const [uploading, setUploading] = useState(false);
  const [openId, setOpenId] = useState<string>();
  const filter = project ? { project_id: project.id } : { customer_id: customer?.id };
  const query = useApiList<Page<BusinessDocument>>("/documents", { ...filter, page });
  return (
    <Panel
      title="Documents"
      action={
        can("documents:upload") && (
          <Button size="sm" variant="outline" onClick={() => setUploading(true)}>
            Upload
          </Button>
        )
      }
    >
      <QueryBoundary query={query} rows={3}>
        {(data) =>
          data.items.length === 0 ? (
            <EmptyState icon={FileText} title="No documents here yet" />
          ) : (
            <DocumentTable data={data} onPage={setPage} onOpen={setOpenId} />
          )
        }
      </QueryBoundary>
      <UploadDialog
        open={uploading}
        onOpenChange={setUploading}
        customer={customer}
        project={project}
      />
      <DocumentSheet id={openId} onClose={() => setOpenId(undefined)} />
    </Panel>
  );
}
