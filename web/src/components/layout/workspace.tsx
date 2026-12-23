"use client";

import { createContext, useContext, useMemo, type ReactNode } from "react";
import { createApiClient, type ApiClient } from "@/lib/api-client";
import { todayIn } from "@/lib/format";
import type { Membership, Organization, Permission, Role, User } from "@/types/api";

type Workspace = {
  user: User;
  organization: Organization;
  memberships: Membership[];
  role: Role;
  api: ApiClient;
  /** Hides controls the API would refuse anyway. The API is what enforces permissions. */
  can: (permission: Permission) => boolean;
  /** Today's date where the organization works. */
  today: string;
};

const WorkspaceContext = createContext<Workspace | null>(null);

export function WorkspaceProvider({
  user,
  memberships,
  organizationId,
  children,
}: {
  user: User;
  memberships: Membership[];
  organizationId: string;
  children: ReactNode;
}) {
  const value = useMemo(() => {
    const current = memberships.find((item) => item.organization.id === organizationId);
    if (!current) throw new Error("The current organization is missing from the memberships");
    return {
      user,
      memberships,
      organization: current.organization,
      role: current.role,
      api: createApiClient(organizationId),
      can: (permission: Permission) => current.permissions.includes(permission),
      today: todayIn(current.organization.timezone),
    };
  }, [user, memberships, organizationId]);
  return <WorkspaceContext value={value}>{children}</WorkspaceContext>;
}

export function useWorkspace(): Workspace {
  const value = useContext(WorkspaceContext);
  if (!value) throw new Error("useWorkspace must be used inside WorkspaceProvider");
  return value;
}
