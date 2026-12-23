import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main className="grid min-h-dvh place-items-center p-6 text-center">
      <div>
        <h1 className="text-lg font-semibold">Page not found</h1>
        <p className="text-muted-foreground mt-1 text-sm">
          The address may be wrong or out of date.
        </p>
        <Button asChild className="mt-4">
          <Link href="/overview">Go to overview</Link>
        </Button>
      </div>
    </main>
  );
}
