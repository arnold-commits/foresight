import Link from "next/link";

// Placeholder landing — replaced by the hero-demo landing page in milestone 8.
export default function HomePage() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center px-4 text-center">
      <h1 className="text-4xl font-bold tracking-tight">Foresight</h1>
      <p className="mt-3 max-w-md text-slate-600">
        Type a money decision in plain English. Watch your possible futures
        unfold on an interactive timeline.
      </p>
      <div className="mt-8 flex gap-3">
        <Link
          href="/login"
          className="rounded-lg bg-brand-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-brand-700"
        >
          Get started
        </Link>
      </div>
    </main>
  );
}
