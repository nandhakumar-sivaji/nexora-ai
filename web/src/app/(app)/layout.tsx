import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { AppShell } from "@/components/layout/app-shell";
import { WorkspaceProvider } from "@/components/layout/workspace";
import { ORG_COOKIE } from "@/lib/org-cookie";
import { requireMe } from "@/lib/session";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { user, memberships } = await requireMe();
  const preferred = (await cookies()).get(ORG_COOKIE)?.value;
  const current = memberships.find((item) => item.organization.id === preferred) ?? memberships[0];
  if (!current) redirect("/onboarding");
  return (
    <WorkspaceProvider
      user={user}
      memberships={memberships}
      organizationId={current.organization.id}
    >
      <AppShell>{children}</AppShell>
    </WorkspaceProvider>
  );
}
