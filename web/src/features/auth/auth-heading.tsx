import type { ReactNode } from "react";

export function AuthHeading({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="mb-6">
      <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
      {children && <div className="text-muted-foreground mt-1 text-sm">{children}</div>}
    </div>
  );
}

export const linkClass = "text-link font-medium underline-offset-4 hover:underline";
