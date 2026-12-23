"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback } from "react";

/** Filters, search and page live in the URL, so they survive reloads and can be shared. */
export function useUrlState() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const set = useCallback(
    (changes: Record<string, string | null>) => {
      const next = new URLSearchParams(searchParams);
      // A new filter starts again at the first page.
      if (!("page" in changes) && !("open" in changes)) next.delete("page");
      for (const [key, value] of Object.entries(changes)) {
        if (value) next.set(key, value);
        else next.delete(key);
      }
      router.replace(next.size ? `${pathname}?${next}` : pathname, { scroll: false });
    },
    [router, pathname, searchParams],
  );

  return {
    get: (key: string) => searchParams.get(key) ?? undefined,
    page: Math.max(1, Number(searchParams.get("page")) || 1),
    set,
  };
}
