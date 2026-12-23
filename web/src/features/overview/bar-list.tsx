import Link from "next/link";

export type Bar = { key: string; label: string; count: number; href: string };

/**
 * Horizontal bars for one measure over a few named groups. One color, because the
 * label already says which group it is. Every value is written out, so it reads as a
 * list without the bars, and each row opens the records it counts.
 */
export function BarList({ label, bars }: { label: string; bars: Bar[] }) {
  const max = Math.max(1, ...bars.map((bar) => bar.count));
  return (
    <ul aria-label={label} className="p-2">
      {bars.map((bar) => (
        <li key={bar.key}>
          <Link
            href={bar.href}
            className="hover:bg-accent grid grid-cols-[6rem_1fr_2.5rem] items-center gap-3 rounded-md px-2 py-2 text-sm"
          >
            <span className="text-muted-foreground truncate">{bar.label}</span>
            <span className="border-l" aria-hidden>
              <span
                className="bg-foreground/60 block h-3.5 rounded-r"
                style={{ width: `${(bar.count / max) * 100}%` }}
              />
            </span>
            <span className="text-right font-medium tabular-nums">{bar.count}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
