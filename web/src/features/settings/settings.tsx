"use client";

import { PageHeader } from "@/components/shared/page";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { OrganizationSettings } from "@/features/settings/organization-settings";
import { ProfileSettings } from "@/features/settings/profile-settings";
import { SecuritySettings } from "@/features/settings/security-settings";
import { useUrlState } from "@/hooks/use-url-state";

export function Settings() {
  const url = useUrlState();
  return (
    <>
      <PageHeader title="Settings" />
      <Tabs
        value={url.get("tab") ?? "organization"}
        onValueChange={(tab) => url.set({ tab: tab === "organization" ? null : tab })}
        className="max-w-2xl"
      >
        <TabsList>
          <TabsTrigger value="organization">Organization</TabsTrigger>
          <TabsTrigger value="profile">Profile</TabsTrigger>
          <TabsTrigger value="security">Security</TabsTrigger>
        </TabsList>
        <TabsContent value="organization">
          <OrganizationSettings />
        </TabsContent>
        <TabsContent value="profile">
          <ProfileSettings />
        </TabsContent>
        <TabsContent value="security">
          <SecuritySettings />
        </TabsContent>
      </Tabs>
    </>
  );
}
