"use client";

import { ViewTransition, type ReactNode } from "react";

/** Fades the old page out and the new one in when the address changes. */
export function PageFade({ children }: { children: ReactNode }) {
  return <ViewTransition default="page-fade">{children}</ViewTransition>;
}
