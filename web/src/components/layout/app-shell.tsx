"use client";

import { cn } from "cn";
import {
  Bell,
  Check,
  ChevronsUpDown,
  CircleHelp,
  LogOut,
  Menu,
  Monitor,
  Moon,
  Plus,
  Sun,
  UserRound,
} from "lucide-react";
import { useTheme } from "next-themes";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, useTransition, type ReactNode } from "react";
import { GlobalSearch } from "@/components/layout/global-search";
import { HelpDialog } from "@/components/layout/help-dialog";
import { Logo } from "@/components/layout/logo";
import { PageFade } from "@/components/layout/page-fade";
import { NAVIGATION } from "@/components/layout/navigation";
import { VerifyEmailBanner } from "@/components/layout/verify-email-banner";
import { useWorkspace } from "@/components/layout/workspace";
import { UserAvatar } from "@/components/shared/badges";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { logout } from "@/features/auth/actions";
import { ROLE } from "@/lib/labels";
import { rememberOrganization } from "@/lib/org-cookie";
import { useApiQuery } from "@/services/queries";

function Navigation({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  return (
    <nav aria-label="Main" className="grid gap-5 px-3">
      {NAVIGATION.map((group, index) => (
        <ul key={index} className="grid gap-0.5">
          {group.map(({ href, label, icon: Icon }) => {
            const active = pathname === href || pathname.startsWith(`${href}/`);
            return (
              <li key={href}>
                <Link
                  href={href}
                  onClick={onNavigate}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "text-muted-foreground hover:bg-accent hover:text-foreground flex h-9 items-center gap-2.5 rounded-md px-2.5 text-sm transition-colors",
                    active && "bg-accent text-foreground font-medium",
                  )}
                >
                  <Icon className={cn("size-4", active && "text-primary")} aria-hidden />
                  {label}
                </Link>
              </li>
            );
          })}
        </ul>
      ))}
    </nav>
  );
}

function OrganizationSwitcher() {
  const { organization, memberships } = useWorkspace();
  function open(id: string) {
    if (id === organization.id) return;
    rememberOrganization(id);
    // A full page load drops everything cached for the previous organization.
    window.location.assign("/overview");
  }
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          className="min-w-0 shrink px-2"
          aria-label={`${organization.name}, switch organization`}
        >
          <span className="truncate">{organization.name}</span>
          <ChevronsUpDown className="text-muted-foreground size-3.5" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-64">
        <DropdownMenuLabel className="text-muted-foreground text-xs font-normal">
          Organizations
        </DropdownMenuLabel>
        {memberships.map((item) => (
          <DropdownMenuItem key={item.organization.id} onSelect={() => open(item.organization.id)}>
            <span className="min-w-0 flex-1">
              <span className="block truncate">{item.organization.name}</span>
              <span className="text-muted-foreground text-xs">{ROLE[item.role].label}</span>
            </span>
            {item.organization.id === organization.id && <Check aria-label="Current" />}
          </DropdownMenuItem>
        ))}
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link href="/onboarding">
            <Plus /> New organization
          </Link>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function NotificationLink() {
  const unread = useApiQuery<{ unread: number }>("/notifications/unread-count", undefined, {
    refetchInterval: 60_000,
  });
  const count = unread.data?.unread ?? 0;
  return (
    <Button variant="ghost" size="icon" asChild>
      <Link
        href="/notifications"
        aria-label={count ? `Notifications, ${count} unread` : "Notifications"}
        className="relative"
      >
        <Bell />
        {count > 0 && (
          <span className="bg-primary text-primary-foreground absolute top-0.5 right-0.5 grid h-4 min-w-4 place-items-center rounded-full px-1 text-[0.625rem] font-medium tabular-nums">
            {count > 99 ? "99+" : count}
          </span>
        )}
      </Link>
    </Button>
  );
}

function UserMenu() {
  const { user } = useWorkspace();
  const { theme, setTheme } = useTheme();
  const [pending, startTransition] = useTransition();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon">
          <span className="sr-only">Your account</span>
          <UserAvatar name={user.full_name} className="size-7" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60">
        <DropdownMenuLabel className="font-normal">
          <span className="block truncate font-medium">{user.full_name}</span>
          <span className="text-muted-foreground block truncate text-xs">{user.email}</span>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link href="/settings?tab=profile">
            <UserRound /> Your profile
          </Link>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuLabel className="text-muted-foreground text-xs font-normal">
          Theme
        </DropdownMenuLabel>
        <DropdownMenuRadioGroup value={theme} onValueChange={setTheme}>
          <DropdownMenuRadioItem value="light">
            <Sun /> Light
          </DropdownMenuRadioItem>
          <DropdownMenuRadioItem value="dark">
            <Moon /> Dark
          </DropdownMenuRadioItem>
          <DropdownMenuRadioItem value="system">
            <Monitor /> Same as device
          </DropdownMenuRadioItem>
        </DropdownMenuRadioGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          disabled={pending}
          onSelect={(event) => {
            event.preventDefault();
            startTransition(logout);
          }}
        >
          <LogOut /> {pending ? "Logging out…" : "Log out"}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  return (
    <div className="min-h-dvh lg:pl-60">
      <a
        href="#content"
        className="bg-primary text-primary-foreground sr-only z-50 rounded-md px-3 py-2 text-sm focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
      >
        Skip to content
      </a>
      <aside className="bg-sidebar fixed inset-y-0 left-0 hidden w-60 flex-col border-r lg:flex">
        <div className="flex h-14 items-center px-5">
          <Link href="/overview" aria-label="Nexora AI, overview">
            <Logo />
          </Link>
        </div>
        <div className="flex-1 overflow-y-auto py-3">
          <Navigation />
        </div>
      </aside>

      <header className="bg-background/90 sticky top-0 z-30 flex h-14 items-center gap-1 border-b px-2 backdrop-blur sm:px-4">
        <Button
          variant="ghost"
          size="icon"
          className="lg:hidden"
          aria-label="Open menu"
          onClick={() => setMenuOpen(true)}
        >
          <Menu />
        </Button>
        <OrganizationSwitcher />
        <div className="ml-auto flex items-center gap-0.5">
          <GlobalSearch />
          <NotificationLink />
          <Button variant="ghost" size="icon" aria-label="Help" onClick={() => setHelpOpen(true)}>
            <CircleHelp />
          </Button>
          <UserMenu />
        </div>
      </header>

      <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
        <SheetContent side="left" className="bg-sidebar w-64 gap-3 p-0 pt-4">
          <SheetTitle className="px-5">
            <Logo />
          </SheetTitle>
          <SheetDescription className="sr-only">Main menu</SheetDescription>
          <Navigation onNavigate={() => setMenuOpen(false)} />
        </SheetContent>
      </Sheet>
      <HelpDialog open={helpOpen} onOpenChange={setHelpOpen} />

      <VerifyEmailBanner />
      <main id="content" tabIndex={-1} className="mx-auto w-full max-w-6xl p-4 outline-none sm:p-6">
        <PageFade>{children}</PageFade>
      </main>
    </div>
  );
}
