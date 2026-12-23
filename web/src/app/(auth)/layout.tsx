import Image from "next/image";
import Link from "next/link";
import { Logo } from "@/components/layout/logo";
import { PageFade } from "@/components/layout/page-fade";
import overview from "../../../public/product/overview.png";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="bg-card grid min-h-dvh lg:grid-cols-[minmax(30rem,5fr)_7fr]">
      <div className="flex flex-col px-5 py-6 sm:px-10">
        <header>
          <Link href="/" aria-label="Nexora AI, home" className="inline-block">
            <Logo />
          </Link>
        </header>
        <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center py-12">
          <PageFade>{children}</PageFade>
        </main>
      </div>
      <aside
        aria-label="About Nexora AI"
        className="bg-brand-red hidden flex-col justify-between overflow-hidden text-white lg:flex"
      >
        <div className="max-w-xl p-12 pb-10 xl:p-16 xl:pb-12">
          <p className="text-3xl leading-tight font-semibold tracking-tight text-balance xl:text-4xl">
            Know what you promised every customer
          </p>
          <p className="mt-4 max-w-md text-white/90">
            Customers, projects, commitments and documents in one shared workspace.
          </p>
        </div>
        {/* Runs off the right and bottom edge on purpose. */}
        <div className="relative ml-12 min-h-0 flex-1 xl:ml-16">
          <Image
            src={overview}
            alt=""
            fill
            sizes="1100px"
            className="rounded-tl-xl object-cover object-left-top shadow-2xl"
            priority
            placeholder="blur"
          />
        </div>
      </aside>
    </div>
  );
}
