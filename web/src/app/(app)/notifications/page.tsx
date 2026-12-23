import type { Metadata } from "next";
import { NotificationList } from "@/features/notifications/notification-list";

export const metadata: Metadata = { title: "Notifications" };

export default function NotificationsPage() {
  return <NotificationList />;
}
