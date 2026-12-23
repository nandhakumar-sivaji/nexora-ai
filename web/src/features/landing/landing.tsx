import {
  Bell,
  Building2,
  CircleCheckBig,
  FileText,
  FolderKanban,
  LayoutDashboard,
  Search,
  ShieldCheck,
  UsersRound,
  type LucideIcon,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { Logo } from "@/components/layout/logo";
import { Button } from "@/components/ui/button";
import commitments from "../../../public/product/commitments.png";
import overview from "../../../public/product/overview.png";

const SECTIONS = [
  ["#features", "Features"],
  ["#how-it-works", "How it works"],
  ["#technology", "Technology"],
  ["#questions", "Questions"],
] as const;

const FEATURES: [LucideIcon, string, string][] = [
  [
    UsersRound,
    "Customers",
    "Contact details, status, notes and the colleague who looks after them, with everything you do for them on the same page.",
  ],
  [
    FolderKanban,
    "Projects",
    "A team, a deadline and progress that is counted from the work itself, not typed in by hand.",
  ],
  [
    FileText,
    "Documents",
    "PDF, Word, text and Markdown files stored next to the customer and project they belong to.",
  ],
  [
    Bell,
    "Reminders",
    "People are told when work is assigned to them, is due soon or has become late.",
  ],
  [
    Search,
    "One search",
    "Press Ctrl K on any page to find a customer, project, commitment or document.",
  ],
  [
    LayoutDashboard,
    "Overview",
    "What is late, what is next and what changed, on the first page you open each morning.",
  ],
];

const STEPS = [
  ["Add a customer", "Create the customer and choose who looks after them."],
  ["Write down what was agreed", "Each commitment gets an owner, a priority and a due date."],
  ["Work from one list", "Tick things off. Projects, history and the overview update themselves."],
];

const SECURITY: [LucideIcon, string, string][] = [
  [
    Building2,
    "Organizations stay apart",
    "The API checks membership on every request, and the database itself refuses rows of another organization.",
  ],
  [
    ShieldCheck,
    "Five roles",
    "Owner, admin, manager, member and viewer. Members only see the work they are part of.",
  ],
  [
    CircleCheckBig,
    "Sessions you control",
    "See every logged-in device and log any of them out. Passwords are stored as Argon2 hashes.",
  ],
];

const TECHNOLOGY = [
  ["Web app", "Next.js, React, TypeScript, Tailwind CSS"],
  ["API", "Python, FastAPI, SQLAlchemy, Pydantic"],
  ["Data", "PostgreSQL with row-level security, Redis"],
  ["Quality", "Pytest, Vitest and Playwright, with accessibility checks on every page"],
];

export const QUESTIONS = [
  [
    "What is a commitment?",
    "Anything someone agreed to do for a customer, such as sending a price list by Friday. It has an owner, a priority and a due date.",
  ],
  [
    "Can I work with colleagues?",
    "Yes. Invite them by email or with a link, and choose what each person may do with a role.",
  ],
  [
    "Can I belong to more than one organization?",
    "Yes. One account can join several, and you switch between them at the top of the page.",
  ],
  [
    "Does Nexora AI use AI today?",
    "Not yet. Answers from your own documents and an assistant that asks for approval before it acts are the next stage of development.",
  ],
] as const;

const wide = "mx-auto w-full max-w-6xl px-5 sm:px-8";
const heading = "text-3xl font-semibold tracking-tight text-balance sm:text-4xl";

export function Landing({ signedIn }: { signedIn: boolean }) {
  return (
    <>
      <header className="absolute inset-x-0 top-0 z-10 text-white">
        <div className={`${wide} flex items-center justify-between gap-4 py-5`}>
          <Logo />
          <nav aria-label="Page sections" className="hidden gap-7 text-sm lg:flex">
            {SECTIONS.map(([href, label]) => (
              <a key={href} href={href} className="text-white/90 hover:text-white">
                {label}
              </a>
            ))}
          </nav>
          <div className="flex items-center gap-1 sm:gap-2">
            {signedIn ? (
              <OnBrand href="/overview">Open workspace</OnBrand>
            ) : (
              <>
                <Button asChild variant="ghost" className="hover:bg-white/10 hover:text-white">
                  <Link href="/login">Log in</Link>
                </Button>
                <OnBrand href="/register">Sign up</OnBrand>
              </>
            )}
          </div>
        </div>
      </header>
      <main>
        <div className="bg-brand-black relative overflow-hidden pt-20 text-white">
          {/* The red stroke of the logo, behind the product. */}
          <div
            aria-hidden
            className="bg-brand-red absolute inset-y-0 -right-[6%] w-[22%] skew-x-[34deg] max-sm:top-[56%]"
          />
          <div className="relative">
            <section className={`${wide} grid gap-12 pt-12 sm:pt-20`}>
              <div className="max-w-3xl">
                <h1 className="text-4xl leading-[1.1] font-semibold tracking-tight text-balance sm:text-6xl">
                  Know what you promised every customer
                </h1>
                <p className="mt-6 max-w-xl text-lg text-pretty text-white/90">
                  Nexora AI keeps customers, projects, commitments and documents in one shared
                  workspace, so your team always knows what is due and who is on it.
                </p>
                <div className="mt-8 flex flex-wrap gap-3">
                  {signedIn ? (
                    <OnBrand href="/overview" large>
                      Open workspace
                    </OnBrand>
                  ) : (
                    <>
                      <OnBrand href="/register" large>
                        Create your workspace
                      </OnBrand>
                      <Button
                        asChild
                        size="lg"
                        variant="outline"
                        className="border-white/40 bg-transparent text-white hover:bg-white/10 hover:text-white dark:border-white/40 dark:bg-transparent dark:hover:bg-white/10"
                      >
                        <Link href="/login">Log in</Link>
                      </Button>
                    </>
                  )}
                </div>
              </div>
              <div className="overflow-hidden rounded-t-xl shadow-2xl">
                <Image
                  src={overview}
                  alt="The Nexora AI overview with key figures, work that is due and active projects"
                  sizes="(max-width: 640px) 200vw, (max-width: 1152px) 100vw, 1088px"
                  // On phones, show the content without the sidebar, large enough to read.
                  className="-mb-[12%] -ml-[34%] h-auto w-[200%] max-w-none sm:ml-0 sm:w-full"
                  priority
                  placeholder="blur"
                />
              </div>
            </section>
          </div>
        </div>

        <section id="features" className={`${wide} py-20 sm:py-28`}>
          <h2 className={`${heading} reveal max-w-2xl`}>
            Everything about a customer in one place
          </h2>
          <dl className="mt-12 grid gap-x-12 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map(([Icon, title, text]) => (
              <div key={title} className="reveal">
                <dt className="flex items-center gap-3 font-semibold">
                  <Icon className="text-link size-5" aria-hidden />
                  {title}
                </dt>
                <dd className="text-muted-foreground mt-2 text-pretty">{text}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section id="how-it-works" className="bg-muted">
          <div className={`${wide} grid items-center gap-12 py-20 sm:py-28 lg:grid-cols-[2fr_3fr]`}>
            <div>
              <h2 className={heading}>From “we will do that” to done</h2>
              <ol className="mt-10 grid gap-7">
                {STEPS.map(([title, text], index) => (
                  <li key={title} className="reveal flex gap-4">
                    <span
                      className="bg-primary text-primary-foreground grid size-8 shrink-0 place-items-center rounded-full text-sm font-semibold"
                      aria-hidden
                    >
                      {index + 1}
                    </span>
                    <div>
                      <h3 className="pt-0.5 font-semibold">{title}</h3>
                      <p className="text-muted-foreground mt-1">{text}</p>
                    </div>
                  </li>
                ))}
              </ol>
            </div>
            <Image
              src={commitments}
              placeholder="blur"
              alt="A list of commitments with due dates, priorities and the person responsible"
              sizes="(max-width: 1024px) 100vw, 640px"
              className="reveal aspect-[2/1] h-auto w-full rounded-xl border object-cover object-top shadow-lg max-sm:aspect-square max-sm:object-[30%_0]"
            />
          </div>
        </section>

        <section className={`${wide} py-20 sm:py-28`}>
          <h2 className={`${heading} reveal max-w-2xl`}>Your data is only seen by your team</h2>
          <dl className="mt-12 grid gap-10 md:grid-cols-3">
            {SECURITY.map(([Icon, title, text]) => (
              <div key={title} className="reveal">
                <dt className="font-semibold">
                  <Icon className="text-link mb-3 size-6" aria-hidden />
                  {title}
                </dt>
                <dd className="text-muted-foreground mt-2 text-pretty">{text}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section id="technology" className="bg-brand-red text-white">
          <div className={`${wide} grid gap-12 py-20 sm:py-28 lg:grid-cols-[2fr_3fr]`}>
            <div>
              <h2 className={heading}>Built with</h2>
              <p className="mt-4 max-w-sm text-pretty text-white/90">
                Open source tools with long track records, and tests that run against a real
                database and a real browser.
              </p>
            </div>
            <dl className="divide-y divide-white/20">
              {TECHNOLOGY.map(([layer, tools]) => (
                <div
                  key={layer}
                  className="reveal grid gap-1 py-5 first:pt-0 sm:grid-cols-[8rem_1fr]"
                >
                  <dt className="text-white/90">{layer}</dt>
                  <dd className="text-lg font-medium">{tools}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>

        <section
          id="questions"
          className={`${wide} grid gap-10 py-20 sm:py-28 lg:grid-cols-[2fr_3fr]`}
        >
          <h2 className={heading}>Questions</h2>
          <dl className="grid gap-8">
            {QUESTIONS.map(([question, answer]) => (
              <div key={question} className="reveal">
                <dt className="text-lg font-semibold">{question}</dt>
                <dd className="text-muted-foreground mt-2 max-w-xl text-pretty">{answer}</dd>
              </div>
            ))}
          </dl>
        </section>
      </main>

      <footer className="border-t">
        <div className={`${wide} flex flex-wrap items-center justify-between gap-x-8 gap-y-5 py-8`}>
          <Logo />
          <nav aria-label="Footer" className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
            {SECTIONS.map(([href, label]) => (
              <a key={href} href={href} className="hover:underline">
                {label}
              </a>
            ))}
            <Link href="/login" className="hover:underline">
              Log in
            </Link>
            <Link href="/register" className="hover:underline">
              Sign up
            </Link>
          </nav>
        </div>
      </footer>
    </>
  );
}

/** The main button on the brand color. */
function OnBrand({ href, large, children }: { href: string; large?: boolean; children: string }) {
  return (
    <Button
      asChild
      size={large ? "lg" : "default"}
      className="bg-primary text-primary-foreground hover:bg-primary/85"
    >
      <Link href={href}>{children}</Link>
    </Button>
  );
}
