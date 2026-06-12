import Link from "next/link";
import { HeroDemo } from "@/components/landing/HeroDemo";
import { TEMPLATES, TEMPLATE_IDS } from "@/lib/agents/templates";

const STEPS = [
  {
    title: "Say it in plain English",
    body: "“Can I afford this hire?” “Should I elect S-corp?” A short conversation — 3 to 6 smart questions — turns your situation into a model.",
  },
  {
    title: "Watch three futures unfold",
    body: "A deterministic engine (not the AI) runs conservative, expected, and optimistic branches over 36 months — cash, taxes, break-even points.",
  },
  {
    title: "Get the read, keep the receipts",
    body: "A plain-English verdict, the numbers that matter, the biggest risk — plus a shareable one-page Decision Brief with every assumption visible.",
  },
];

export default function HomePage() {
  return (
    <div className="min-h-screen bg-slate-50">
      <header className="border-b border-slate-200/70 bg-white/70 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3">
          <span className="font-bold tracking-tight">Foresight</span>
          <nav className="flex items-center gap-4 text-sm">
            <Link href="/upgrade" className="hidden text-slate-500 hover:text-slate-900 sm:inline">
              Pricing
            </Link>
            <Link
              href="/login"
              className="rounded-lg bg-brand-600 px-3.5 py-1.5 font-medium text-white hover:bg-brand-700"
            >
              Sign in
            </Link>
          </nav>
        </div>
      </header>

      <main>
        <section className="px-4 pb-14 pt-14 text-center sm:pt-20">
          <h1 className="mx-auto max-w-2xl text-4xl font-bold tracking-tight sm:text-5xl">
            See your money decision{" "}
            <span className="text-brand-600">before you make it</span>
          </h1>
          <p className="mx-auto mt-4 max-w-xl text-slate-600">
            Describe the decision you&apos;re agonizing over. Foresight builds
            a personalized financial model, runs the scenarios — taxes
            included — and shows you the next 36 months on one timeline.
          </p>
          <div className="mt-7 flex justify-center gap-3">
            <Link
              href="/login"
              className="rounded-xl bg-brand-600 px-6 py-3 text-sm font-semibold text-white shadow-sm hover:bg-brand-700"
            >
              Model my decision — free
            </Link>
          </div>
          <p className="mt-2 text-xs text-slate-400">
            2 free simulations · no card required
          </p>

          <div className="mt-12">
            <HeroDemo />
          </div>
        </section>

        <section className="border-t border-slate-200 bg-white px-4 py-14">
          <div className="mx-auto grid max-w-5xl gap-8 sm:grid-cols-3">
            {STEPS.map((s, i) => (
              <div key={i}>
                <div className="flex h-8 w-8 items-center justify-center rounded-full bg-brand-100 text-sm font-bold text-brand-700">
                  {i + 1}
                </div>
                <h3 className="mt-3 font-semibold">{s.title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-500">
                  {s.body}
                </p>
              </div>
            ))}
          </div>
        </section>

        <section className="px-4 py-14">
          <div className="mx-auto max-w-5xl">
            <h2 className="text-center text-2xl font-bold">
              Decisions it already understands
            </h2>
            <div className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
              {TEMPLATE_IDS.map((id) => (
                <div
                  key={id}
                  className="rounded-2xl border border-slate-200 bg-white p-4"
                >
                  <p className="text-sm font-semibold">{TEMPLATES[id].label}</p>
                  <p className="mt-1 text-xs text-slate-500">
                    {TEMPLATES[id].tagline}
                  </p>
                </div>
              ))}
            </div>
            <p className="mt-4 text-center text-sm text-slate-500">
              …and the fifth one means <em>anything you can describe</em>.
            </p>
          </div>
        </section>

        <section className="border-t border-slate-200 bg-white px-4 py-14 text-center">
          <h2 className="text-2xl font-bold">
            The decision you&apos;re putting off is a conversation away
          </h2>
          <Link
            href="/login"
            className="mt-6 inline-block rounded-xl bg-brand-600 px-6 py-3 text-sm font-semibold text-white hover:bg-brand-700"
          >
            Start free
          </Link>
        </section>
      </main>

      <footer className="border-t border-slate-200 px-4 py-8">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
          <p>© {new Date().getFullYear()} Foresight</p>
          <p className="max-w-md">
            Educational modeling, not tax, legal, or financial advice. Review
            decisions with a credentialed professional.
          </p>
        </div>
      </footer>
    </div>
  );
}
