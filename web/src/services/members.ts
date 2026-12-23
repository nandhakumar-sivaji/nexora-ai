"use client";

import { useWorkspace } from "@/components/layout/workspace";
import { useApiQuery } from "@/services/queries";
import type { Member } from "@/types/api";

export const UNASSIGNED = "none";

export function useMembers() {
  return useApiQuery<Member[]>("/members", undefined, { staleTime: 60_000 });
}

/** Select options for "assigned to", with the current user first. */
export function useAssigneeOptions() {
  const { user } = useWorkspace();
  const members = useMembers().data ?? [];
  const others = members.filter((member) => member.user_id !== user.id);
  return [
    { value: user.id, label: `${user.full_name} (you)` },
    ...others.map((member) => ({ value: member.user_id, label: member.full_name })),
  ];
}
