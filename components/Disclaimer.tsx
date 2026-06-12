export function Disclaimer({ compact = false }: { compact?: boolean }) {
  if (compact) {
    return (
      <p className="text-xs leading-relaxed text-slate-400">
        Educational model — not tax, legal, or financial advice. Federal taxes
        only; projections reflect your assumptions. Review with a credentialed
        professional before acting.
      </p>
    );
  }
  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
      <p className="text-sm leading-relaxed text-slate-500">
        <span className="font-medium text-slate-600">
          A note on what this is:
        </span>{" "}
        Foresight is an educational modeling tool, not tax, legal, or financial
        advice. Projections are scenarios built from your assumptions, not
        predictions — and only federal taxes are modeled. Before acting on a
        decision like this one, it&apos;s worth an hour with a CPA or advisor
        who knows your full situation.
      </p>
    </div>
  );
}
