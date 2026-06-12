import Link from "next/link";
import { SignOutButton } from "./SignOutButton";

export function AppHeader({ email }: { email?: string | null }) {
  return (
    <header className="no-print border-b border-slate-200 bg-white">
      <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3">
        <Link href="/dashboard" className="font-bold tracking-tight">
          Foresight
        </Link>
        <div className="flex items-center gap-4">
          {email && (
            <span className="hidden text-sm text-slate-400 sm:inline">
              {email}
            </span>
          )}
          <SignOutButton />
        </div>
      </div>
    </header>
  );
}
