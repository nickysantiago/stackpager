import { ArrowRight, Plus } from "lucide-react";
import Link from "next/link";
import { AlertRow } from "@/components/alert-row";
import { EmailCard } from "@/components/builder/email-preview";
import { buttonClass } from "@/components/button";
import { Pager } from "@/components/landing/pager";
import { Logo } from "@/components/logo";
import { ThemeToggle } from "@/components/theme-toggle";
import { ToolIcon } from "@/components/tool-icon";
import { categories } from "@/lib/catalog";
import { exampleAlerts } from "@/lib/examples";
import { defaultRules } from "@/lib/stacks";

// Placeholder destinations until these pages exist.
const headerLinks = ["Docs", "Pricing", "Changelog"];
const footerLinks = ["Docs", "Pricing", "Changelog", "Status", "Privacy", "Terms"];

const steps = [
  {
    title: "Name it and pick your tools",
    body: "Choose from frameworks, databases, auth providers, CI, operating systems and infrastructure. Add versions if you know them.",
  },
  {
    title: "Decide what reaches you",
    body: "Set the lowest severity you care about, add end-of-life dates or new releases, and say who gets the email.",
  },
  {
    title: "Act on one clear email",
    body: "Each alert names the tool, the stack it affects and the version that fixes it.",
  },
];

const feed = [
  exampleAlerts.openssh,
  exampleAlerts.nextjs,
  exampleAlerts.postgresqlEnd,
  exampleAlerts.postgresqlRelease,
];

const shell = "mx-auto w-full max-w-6xl px-5 sm:px-8";
const heading = "text-3xl leading-tight font-semibold tracking-tight text-balance sm:text-4xl";

function CreateStackLink() {
  return (
    <Link href="/stacks/new" className={buttonClass("primary", "lg")}>
      Create stack
      <ArrowRight className="size-4" aria-hidden="true" />
    </Link>
  );
}

export default function LandingPage() {
  return (
    <>
      <header className="sticky top-0 z-30 border-b border-line bg-canvas/85 backdrop-blur-md">
        <div className={`${shell} flex h-16 items-center gap-3 md:gap-8`}>
          <Link href="/" className="rounded-lg">
            <Logo />
          </Link>
          <nav aria-label="Main" className="hidden gap-6 text-sm text-ink-2 md:flex">
            {headerLinks.map((label) => (
              <a key={label} href="#" className="hover:text-ink">
                {label}
              </a>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-1 sm:gap-2">
            <Link href="/stacks" className={buttonClass("ghost", "sm")}>
              Sign in
            </Link>
            <Link href="/stacks/new" className={buttonClass("primary", "sm", "max-sm:hidden")}>
              Create stack
            </Link>
            <ThemeToggle className="ml-2" />
          </div>
        </div>
      </header>

      <main className="overflow-x-clip">
        <section
          className={`${shell} grid items-center gap-14 pt-16 pb-24 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] lg:gap-10 lg:pt-28 lg:pb-32`}
        >
          <div>
            <h1 className="text-[2.6rem] leading-[1.04] font-semibold tracking-[-0.035em] text-balance sm:text-6xl">
              Get paged when your stack is at risk
            </h1>
            <p className="mt-6 max-w-[48ch] text-lg leading-relaxed text-ink-2">
              Tell Stackpager what you run. It watches those tools around the clock for serious vulnerabilities and
              important news, and emails you when something needs a fix.
            </p>
            <div className="mt-9 flex flex-wrap gap-3">
              <CreateStackLink />
              <Link href="/stacks/storefront" className={buttonClass("secondary", "lg")}>
                See a sample stack
              </Link>
            </div>
          </div>
          <div className="flex justify-center lg:justify-end">
            <Pager />
          </div>
        </section>

        <section className="border-t border-line bg-surface/50 py-20 sm:py-28">
          <div className={`${shell} grid gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] lg:gap-14`}>
            <div>
              <h2 className={heading}>Only the news that affects you</h2>
              <p className="mt-4 leading-relaxed text-ink-2">
                Security advisories, support dates and new releases, filtered down to the tools and versions in your
                stack.
              </p>
            </div>
            <ul className="divide-y divide-line self-start rounded-xl border border-line bg-surface">
              {feed.map((alert) => (
                <AlertRow key={alert.id} alert={alert} linked={false} />
              ))}
            </ul>
          </div>
        </section>

        <section className="border-t border-line py-20 sm:py-28">
          <div className={`${shell} grid items-center gap-14 lg:grid-cols-2`}>
            <div>
              <h2 className={heading}>Set it up in about a minute</h2>
              <ol className="mt-10 space-y-8">
                {steps.map((step, index) => (
                  <li key={step.title} className="flex gap-4">
                    <span className="grid size-7 shrink-0 place-items-center rounded-full bg-line text-sm font-medium tabular-nums">
                      {index + 1}
                    </span>
                    <div>
                      <h3 className="font-medium">{step.title}</h3>
                      <p className="mt-1 max-w-[46ch] leading-relaxed text-ink-2">{step.body}</p>
                    </div>
                  </li>
                ))}
              </ol>
            </div>
            <div className="w-full max-w-md lg:justify-self-end">
              <EmailCard stackName="Storefront" rules={defaultRules} alert={exampleAlerts.rails} count={1} />
            </div>
          </div>
        </section>

        <section className="border-t border-line bg-surface/50 py-20 sm:py-28">
          <div className={shell}>
            <h2 className={heading}>Start with a tool you already run</h2>
            <p className="mt-4 text-ink-2">Pick one to open the stack builder with it selected.</p>
            <div className="mt-12 divide-y divide-line border-y border-line">
              {categories.map((category) => (
                <div key={category.id} className="grid gap-3 py-5 md:grid-cols-[11rem_minmax(0,1fr)]">
                  <h3 className="pt-1.5 text-sm text-ink-3">{category.name}</h3>
                  <ul className="flex flex-wrap gap-1.5">
                    {category.tools.map((tool) => (
                      <li key={tool.id}>
                        <Link
                          href={`/stacks/new?tools=${tool.id}`}
                          prefetch={false}
                          className="group flex h-9 items-center gap-2 rounded-lg px-2.5 text-sm text-ink-2 transition-colors hover:bg-raised hover:text-ink"
                        >
                          <ToolIcon tool={tool} className="size-4" />
                          {tool.name}
                          <Plus
                            className="size-3.5 text-ink-3 opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100"
                            aria-hidden="true"
                          />
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
            <div className="mt-12">
              <CreateStackLink />
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-line py-10">
        <div className={`${shell} flex flex-wrap items-center justify-between gap-6`}>
          <Logo />
          <nav aria-label="Footer" className="flex flex-wrap gap-x-6 gap-y-2 text-sm text-ink-3">
            {footerLinks.map((label) => (
              <a key={label} href="#" className="hover:text-ink">
                {label}
              </a>
            ))}
          </nav>
        </div>
      </footer>
    </>
  );
}
