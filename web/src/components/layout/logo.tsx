import { cn } from "cn";

/** An N cut into two white posts joined by one red stroke, on a black tile. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden>
      <rect width="32" height="32" rx="7" fill="#0b0a0a" />
      <path d="M6.5 6.5H12.6L25.5 25.5H19.4Z" fill="#ef2b3a" />
      <path d="M6.5 10.9V25.5H11.9V18.9Z M25.5 21.1V6.5H20.1V13.1Z" fill="#fff" />
    </svg>
  );
}

export function Logo({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2.5 text-base font-semibold", className)}>
      <LogoMark className="size-8" />
      Nexora AI
    </span>
  );
}
