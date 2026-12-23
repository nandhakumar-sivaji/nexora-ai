import type {
  CommitmentStatus,
  CustomerStatus,
  DocumentType,
  EntityType,
  Priority,
  ProjectStatus,
  Role,
} from "@/types/api";

export type Tone = "neutral" | "accent" | "success" | "warning" | "danger";
type Labels<K extends string> = Record<K, { label: string; tone: Tone }>;

export const CUSTOMER_STATUS: Labels<CustomerStatus> = {
  lead: { label: "Lead", tone: "accent" },
  active: { label: "Active", tone: "success" },
  inactive: { label: "Inactive", tone: "neutral" },
};

export const PROJECT_STATUS: Labels<ProjectStatus> = {
  planning: { label: "Planning", tone: "neutral" },
  in_progress: { label: "In progress", tone: "accent" },
  on_hold: { label: "On hold", tone: "warning" },
  completed: { label: "Completed", tone: "success" },
  cancelled: { label: "Cancelled", tone: "danger" },
};

export const COMMITMENT_STATUS: Labels<CommitmentStatus> = {
  pending: { label: "Pending", tone: "neutral" },
  in_progress: { label: "In progress", tone: "accent" },
  completed: { label: "Completed", tone: "success" },
  cancelled: { label: "Cancelled", tone: "danger" },
};

export const PRIORITY: Labels<Priority> = {
  low: { label: "Low", tone: "neutral" },
  medium: { label: "Medium", tone: "accent" },
  high: { label: "High", tone: "warning" },
  urgent: { label: "Urgent", tone: "danger" },
};

export const DOCUMENT_TYPE: Record<DocumentType, string> = {
  pdf: "PDF",
  docx: "Word",
  txt: "Text",
  md: "Markdown",
};

export const ROLE: Record<Role, { label: string; description: string }> = {
  owner: { label: "Owner", description: "Full access, including other owners" },
  admin: { label: "Admin", description: "Manages people, settings and all work" },
  manager: { label: "Manager", description: "Manages customers, projects and commitments" },
  member: { label: "Member", description: "Sees and works on what is assigned to them" },
  viewer: { label: "Viewer", description: "Can read everything and change nothing" },
};

export function options<K extends string>(labels: Record<K, { label: string }>) {
  return (Object.keys(labels) as K[]).map((value) => ({ value, label: labels[value].label }));
}

/** Where a record opens. Commitments and documents open in a panel on their list page. */
export function entityHref(type: EntityType, id: string): string {
  switch (type) {
    case "customer":
      return `/customers/${id}`;
    case "project":
      return `/projects/${id}`;
    case "commitment":
      return `/commitments?open=${id}`;
    case "document":
      return `/documents?open=${id}`;
    case "member":
      return "/team";
    case "organization":
      return "/settings";
  }
}

/** The roles this person may give to others. Only owners can make another owner. */
export function assignableRoles(role: Role) {
  return options(ROLE).filter(({ value }) => value !== "owner" || role === "owner");
}

export function isClosed(status: CommitmentStatus | ProjectStatus): boolean {
  return status === "completed" || status === "cancelled";
}
