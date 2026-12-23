"use client";

import { Person } from "@/components/shared/badges";
import { Pagination } from "@/components/shared/list-controls";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatBytes, formatDate } from "@/lib/format";
import { DOCUMENT_TYPE } from "@/lib/labels";
import type { BusinessDocument, Page } from "@/types/api";

export function DocumentTable({
  data,
  onPage,
  onOpen,
}: {
  data: Page<BusinessDocument>;
  onPage: (page: number) => void;
  onOpen: (id: string) => void;
}) {
  return (
    <>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Title</TableHead>
            <TableHead>Type</TableHead>
            <TableHead className="hidden sm:table-cell">Size</TableHead>
            <TableHead className="hidden md:table-cell">Uploaded by</TableHead>
            <TableHead className="hidden lg:table-cell">Uploaded</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {data.items.map((document) => {
            const context = [document.customer?.name, document.project?.name].filter(Boolean);
            return (
              <TableRow key={document.id} className="relative">
                <TableCell className="max-w-64 whitespace-normal">
                  <button
                    type="button"
                    onClick={() => onOpen(document.id)}
                    className="text-left font-medium break-words after:absolute after:inset-0 hover:underline"
                  >
                    {document.title}
                  </button>
                  {context.length > 0 && (
                    <p className="text-muted-foreground text-xs">{context.join(" · ")}</p>
                  )}
                </TableCell>
                <TableCell>{DOCUMENT_TYPE[document.file_type]}</TableCell>
                <TableCell className="text-muted-foreground hidden tabular-nums sm:table-cell">
                  {formatBytes(document.size_bytes)}
                </TableCell>
                <TableCell className="hidden md:table-cell">
                  <Person user={document.uploader} />
                </TableCell>
                <TableCell className="text-muted-foreground hidden lg:table-cell">
                  {formatDate(document.created_at)}
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
      <Pagination page={data.page} pageSize={data.page_size} total={data.total} onChange={onPage} />
    </>
  );
}
