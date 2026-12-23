// Shapes returned by the API. Keep in step with api/app/schemas.

export type Role = "owner" | "admin" | "manager" | "member" | "viewer";
export type Permission =
  | "org:update"
  | "members:manage"
  | "customers:write"
  | "customers:delete"
  | "projects:write"
  | "commitments:create"
  | "commitments:manage"
  | "documents:upload"
  | "documents:manage";

export type User = {
  id: string;
  email: string;
  full_name: string;
  job_title: string | null;
  email_verified_at: string | null;
};

export type Organization = {
  id: string;
  name: string;
  industry: string | null;
  website: string | null;
  timezone: string;
  created_at: string;
};

export type Membership = { organization: Organization; role: Role; permissions: Permission[] };
export type Me = { user: User; memberships: Membership[] };

export type UserRef = { id: string; full_name: string; email: string };
export type NamedRef = { id: string; name: string };
export type Page<T> = { items: T[]; total: number; page: number; page_size: number };

export type CustomerStatus = "lead" | "active" | "inactive";
export type Customer = {
  id: string;
  name: string;
  company_name: string | null;
  email: string | null;
  phone: string | null;
  address: string | null;
  industry: string | null;
  status: CustomerStatus;
  notes: string | null;
  assignee: UserRef | null;
  archived_at: string | null;
  created_at: string;
  updated_at: string;
};

export type ProjectStatus = "planning" | "in_progress" | "on_hold" | "completed" | "cancelled";
export type Project = {
  id: string;
  name: string;
  description: string | null;
  status: ProjectStatus;
  customer: NamedRef | null;
  members: UserRef[];
  start_date: string | null;
  deadline: string | null;
  completed_at: string | null;
  archived_at: string | null;
  is_overdue: boolean;
  commitments_total: number;
  commitments_completed: number;
  created_at: string;
  updated_at: string;
};

export type Priority = "low" | "medium" | "high" | "urgent";
export type CommitmentStatus = "pending" | "in_progress" | "completed" | "cancelled";
export type Commitment = {
  id: string;
  title: string;
  description: string | null;
  status: CommitmentStatus;
  priority: Priority;
  due_date: string | null;
  is_overdue: boolean;
  completed_at: string | null;
  customer: NamedRef | null;
  project: NamedRef | null;
  assignee: UserRef | null;
  can_edit: boolean;
  can_delete: boolean;
  created_at: string;
  updated_at: string;
};

export type DocumentType = "pdf" | "docx" | "txt" | "md";
export type BusinessDocument = {
  id: string;
  title: string;
  filename: string;
  file_type: DocumentType;
  size_bytes: number;
  customer: NamedRef | null;
  project: NamedRef | null;
  uploader: UserRef | null;
  can_edit: boolean;
  created_at: string;
  updated_at: string;
};

export type EntityType =
  "organization" | "member" | "customer" | "project" | "commitment" | "document";

export type Activity = {
  id: string;
  action: string;
  entity_type: EntityType;
  entity_id: string;
  entity_label: string;
  customer_id: string | null;
  project_id: string | null;
  changes: Record<string, { from: unknown; to: unknown }>;
  actor: UserRef | null;
  created_at: string;
};

export type Notification = {
  id: string;
  kind: "assignment" | "due_soon" | "overdue";
  title: string;
  entity_type: EntityType;
  entity_id: string;
  created_at: string;
  read_at: string | null;
};

export type Dashboard = {
  metrics: {
    customers: number;
    active_projects: number;
    completed_projects: number;
    pending_commitments: number;
    overdue_commitments: number;
    documents: number;
  };
  projects_by_status: { key: ProjectStatus; count: number }[];
  commitments_by_priority: { key: Priority; count: number }[];
  overdue: Commitment[];
  upcoming: Commitment[];
  active_projects: Project[];
  recent_activity: Activity[];
};

export type SearchHit = {
  type: EntityType;
  id: string;
  title: string;
  subtitle: string | null;
};

export type Member = {
  user_id: string;
  full_name: string;
  email: string;
  job_title: string | null;
  role: Role;
  joined_at: string;
};

export type Invitation = {
  id: string;
  email: string;
  role: Role;
  created_at: string;
  expires_at: string;
};

export type InvitationPreview = {
  organization_name: string;
  email: string;
  role: Role;
  expires_at: string;
};

export type LoginSession = {
  id: string;
  user_agent: string | null;
  created_at: string;
  last_used_at: string;
  is_current: boolean;
};

export type AuthResult = {
  user: User;
  access_token: string;
  access_token_expires_at: string;
  refresh_token: string | null;
};
