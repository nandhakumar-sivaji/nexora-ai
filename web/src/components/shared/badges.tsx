import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { formatDate, formatDue, initials } from "@/lib/format";
import type { Tone } from "@/lib/labels";
import { cn } from "cn";
import type { UserRef } from "@/types/api";

const TONES: Record<Tone, string> = {
  neutral: "bg-muted-foreground",
  accent: "bg-primary",
  success: "bg-success",
  warning: "bg-warning",
  danger: "bg-destructive",
};

/** A colored dot with a text label, so color is never the only signal. */
export function StatusBadge({ label, tone }: { label: string; tone: Tone }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-md border px-1.5 py-0.5 text-xs whitespace-nowrap">
      <span className={cn("size-1.5 rounded-full", TONES[tone])} aria-hidden />
      {label}
    </span>
  );
}

export function DueDate({
  value,
  overdue,
  today,
  closed,
}: {
  value: string | null;
  overdue: boolean;
  today: string;
  /** Finished or cancelled, so it can no longer be late. */
  closed?: boolean;
}) {
  if (!value) return <span className="text-muted-foreground">No date</span>;
  return (
    <time
      dateTime={value}
      className={cn("whitespace-nowrap", overdue && "text-destructive font-medium")}
    >
      {closed ? formatDate(value) : formatDue(value, today)}
    </time>
  );
}

export function UserAvatar({ name, className }: { name: string; className?: string }) {
  return (
    <Avatar className={cn("size-6", className)} aria-hidden>
      <AvatarFallback className="bg-accent text-accent-foreground text-[0.625rem] font-medium">
        {initials(name)}
      </AvatarFallback>
    </Avatar>
  );
}

export function Person({ user }: { user: UserRef | null }) {
  if (!user) return <span className="text-muted-foreground">Unassigned</span>;
  return (
    <span className="inline-flex min-w-0 items-center gap-2">
      <UserAvatar name={user.full_name} />
      <span className="truncate">{user.full_name}</span>
    </span>
  );
}

export function PeopleStack({ people }: { people: UserRef[] }) {
  if (people.length === 0) return <span className="text-muted-foreground">No one yet</span>;
  return (
    <span
      className="flex -space-x-1.5"
      role="img"
      aria-label={people.map((person) => person.full_name).join(", ")}
      title={people.map((person) => person.full_name).join(", ")}
    >
      {people.slice(0, 4).map((person) => (
        <UserAvatar key={person.id} name={person.full_name} className="ring-card ring-2" />
      ))}
      {people.length > 4 && (
        <span className="bg-muted ring-card grid size-6 place-items-center rounded-full text-[0.625rem] ring-2">
          +{people.length - 4}
        </span>
      )}
    </span>
  );
}

export function ProgressBar({ value, label }: { value: number; label: string }) {
  return (
    <div
      role="progressbar"
      aria-valuenow={value}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label={label}
      className="bg-muted h-1.5 w-full overflow-hidden rounded-full"
    >
      <div
        className="bg-primary h-full rounded-full transition-[width]"
        style={{ width: `${value}%` }}
      />
    </div>
  );
}
