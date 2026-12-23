"use client";

import { useState } from "react";
import { useWorkspace } from "@/components/layout/workspace";
import { UserAvatar } from "@/components/shared/badges";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { FilterSelect } from "@/components/shared/list-controls";
import { PageHeader, Panel } from "@/components/shared/page";
import { QueryBoundary } from "@/components/shared/states";
import { Button } from "@/components/ui/button";
import { InviteDialog } from "@/features/team/invite-dialog";
import { formatDate } from "@/lib/format";
import { assignableRoles, ROLE } from "@/lib/labels";
import { useMembers } from "@/services/members";
import { useApiMutation, useApiQuery } from "@/services/queries";
import type { Invitation, Member } from "@/types/api";

export function Team() {
  const { can } = useWorkspace();
  const members = useMembers();
  const [inviting, setInviting] = useState(false);
  const canManage = can("members:manage");
  return (
    <>
      <PageHeader
        title="Team"
        actions={canManage && <Button onClick={() => setInviting(true)}>Invite someone</Button>}
      />
      <div className="grid gap-6">
        <Panel title="Members">
          <QueryBoundary query={members} rows={3}>
            {(items) => (
              <ul className="divide-y">
                {items.map((member) => (
                  <MemberRow key={member.user_id} member={member} />
                ))}
              </ul>
            )}
          </QueryBoundary>
        </Panel>
        {canManage && <Invitations />}
        <Panel title="What each role can do">
          <dl className="grid gap-3 p-4 text-sm">
            {Object.values(ROLE).map((role) => (
              <div key={role.label} className="flex flex-wrap gap-x-4">
                <dt className="w-20 font-medium">{role.label}</dt>
                <dd className="text-muted-foreground">{role.description}</dd>
              </div>
            ))}
          </dl>
        </Panel>
      </div>
      <InviteDialog open={inviting} onOpenChange={setInviting} />
    </>
  );
}

function MemberRow({ member }: { member: Member }) {
  const { user, role: myRole, can, organization } = useWorkspace();
  const [confirming, setConfirming] = useState(false);
  const isMe = member.user_id === user.id;
  // Admins cannot change or remove owners.
  const canChange = can("members:manage") && (myRole === "owner" || member.role !== "owner");
  const changeRole = useApiMutation<string>(
    (api, role) => api.put(`/members/${member.user_id}/role`, { role }),
    {
      success: `Role of ${member.full_name} changed`,
      // My own permissions changed, and they come from the server.
      onSuccess: () => {
        if (isMe) window.location.reload();
      },
    },
  );
  const remove = useApiMutation((api) => api.delete(`/members/${member.user_id}`), {
    success: isMe ? undefined : `${member.full_name} removed`,
    onSuccess: () => {
      setConfirming(false);
      if (isMe) window.location.assign("/overview");
    },
  });
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 text-sm">
      <UserAvatar name={member.full_name} className="size-8" />
      <div className="min-w-0 flex-1 basis-40">
        <p className="truncate font-medium">
          {member.full_name}
          {isMe && <span className="text-muted-foreground font-normal"> (you)</span>}
        </p>
        <p className="text-muted-foreground truncate text-xs">
          {[member.job_title, member.email].filter(Boolean).join(" · ")}
        </p>
      </div>
      <span className="text-muted-foreground hidden text-xs md:block">
        Joined {formatDate(member.joined_at)}
      </span>
      {canChange ? (
        <FilterSelect
          label={`Role of ${member.full_name}`}
          value={member.role}
          onChange={(role) => {
            if (role && role !== member.role) changeRole.mutate(role);
          }}
          options={assignableRoles(myRole)}
        />
      ) : (
        <span>{ROLE[member.role].label}</span>
      )}
      {(isMe || canChange) && (
        <Button variant="ghost" size="sm" onClick={() => setConfirming(true)}>
          {isMe ? "Leave" : "Remove"}
        </Button>
      )}
      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title={isMe ? `Leave ${organization.name}?` : `Remove ${member.full_name}?`}
        description={
          isMe
            ? "You lose access at once. Your assigned work becomes unassigned, and you need a new invitation to come back."
            : "They lose access at once. Their assigned work becomes unassigned."
        }
        confirmLabel={isMe ? "Leave" : "Remove"}
        pending={remove.isPending}
        onConfirm={() => remove.mutate()}
      />
    </li>
  );
}

function Invitations() {
  const query = useApiQuery<Invitation[]>("/invitations");
  const revoke = useApiMutation<string>((api, id) => api.delete(`/invitations/${id}`), {
    success: "Invitation withdrawn",
  });
  return (
    <Panel title="Open invitations">
      <QueryBoundary query={query} rows={1}>
        {(items) =>
          items.length === 0 ? (
            <p className="text-muted-foreground px-4 py-6 text-sm">No open invitations.</p>
          ) : (
            <ul className="divide-y">
              {items.map((invitation) => (
                <li
                  key={invitation.id}
                  className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3 text-sm"
                >
                  <span className="min-w-0 flex-1 basis-40 truncate font-medium">
                    {invitation.email}
                  </span>
                  <span>{ROLE[invitation.role].label}</span>
                  <ExpiryNote date={invitation.expires_at} />
                  <Button
                    variant="ghost"
                    size="sm"
                    aria-label={`Withdraw the invitation for ${invitation.email}`}
                    disabled={revoke.isPending}
                    onClick={() => revoke.mutate(invitation.id)}
                  >
                    Withdraw
                  </Button>
                </li>
              ))}
            </ul>
          )
        }
      </QueryBoundary>
    </Panel>
  );
}

function ExpiryNote({ date }: { date: string }) {
  const [now] = useState(() => Date.now());
  return (
    <span className="text-muted-foreground text-xs">
      {Date.parse(date) < now ? "Expired" : "Expires"} {formatDate(date)}
    </span>
  );
}
