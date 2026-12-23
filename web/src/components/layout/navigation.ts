import {
  Bell,
  CircleCheckBig,
  FileText,
  FolderKanban,
  LayoutDashboard,
  Settings,
  Users,
  UsersRound,
  type LucideIcon,
} from "lucide-react";

export type NavItem = { href: string; label: string; icon: LucideIcon };

/** Only pages that exist are listed. New modules are added here when they are built. */
export const NAVIGATION: NavItem[][] = [
  [
    { href: "/overview", label: "Overview", icon: LayoutDashboard },
    { href: "/customers", label: "Customers", icon: UsersRound },
    { href: "/projects", label: "Projects", icon: FolderKanban },
    { href: "/commitments", label: "Commitments", icon: CircleCheckBig },
    { href: "/documents", label: "Documents", icon: FileText },
  ],
  [
    { href: "/notifications", label: "Notifications", icon: Bell },
    { href: "/team", label: "Team", icon: Users },
    { href: "/settings", label: "Settings", icon: Settings },
  ],
];
