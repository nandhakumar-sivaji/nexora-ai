import type { Metadata } from "next";
import { Invitation } from "@/features/auth/invitation";
import { getMe } from "@/lib/session";

export const metadata: Metadata = { title: "Invitation" };

export default async function InvitePage() {
  const me = await getMe();
  return <Invitation signedInAs={me?.user.email ?? null} />;
}
