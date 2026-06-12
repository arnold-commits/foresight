"use client";

import { useMemo, useState } from "react";
import { runEngine } from "@/lib/engine";
import type { EngineOutput, TemplateId } from "@/lib/engine/types";
import { TEMPLATE_SCHEMAS } from "@/lib/agents/schemas";
import { BranchTimeline } from "@/components/timeline/BranchTimeline";
import { HeadlineMetrics } from "./HeadlineMetrics";
import { BranchCards } from "./BranchCards";
import { FlagList } from "./FlagList";
import { Narration } from "./Narration";
import { AssumptionsPanel } from "./AssumptionsPanel";

/**
 * Client island for a simulation's results. Holds the editable parameter set;
 * edits re-run the pure-TS engine in the browser instantly. Saving persists
 * via /api/simulate (no credit consumed) and re-streams the narration.
 */
export function ResultsInteractive({
  simulationId,
  templateId,
  initialParameters,
  initialOutput,
  initialNarration,
}: {
  simulationId: string;
  templateId: TemplateId;
  initialParameters: Record<string, unknown>;
  initialOutput: EngineOutput;
  initialNarration: string | null;
}) {
  const [parameters, setParameters] = useState(initialParameters);
  const [savedParameters, setSavedParameters] = useState(initialParameters);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  // Bumps when a save lands so the narration re-streams against new numbers.
  const [narrationVersion, setNarrationVersion] = useState(0);

  const dirty = parameters !== savedParameters;

  // Instant preview: validate + re-run locally; fall back to last good output
  // while an edit is mid-keystroke-invalid.
  const { output, invalid } = useMemo(() => {
    const parsed = TEMPLATE_SCHEMAS[templateId].safeParse(parameters);
    if (!parsed.success) return { output: null, invalid: true };
    try {
      return { output: runEngine(templateId, parsed.data as never), invalid: false };
    } catch {
      return { output: null, invalid: true };
    }
  }, [templateId, parameters]);

  const shown = output ?? initialOutput;

  async function save() {
    if (!output) return;
    setSaving(true);
    setSaveError(null);
    const res = await fetch("/api/simulate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ simulationId, templateId, parameters }),
    });
    setSaving(false);
    if (!res.ok) {
      setSaveError("Couldn't save — please try again.");
      return;
    }
    setSavedParameters(parameters);
    setNarrationVersion((n) => n + 1);
  }

  return (
    <div className="space-y-5">
      <HeadlineMetrics metrics={shown.headline} />
      <BranchTimeline output={shown} />
      {dirty && (
        <p className="no-print rounded-xl bg-amber-50 px-4 py-2 text-xs text-amber-800">
          {invalid
            ? "One of the edited values isn't valid — showing the last good run."
            : "You're previewing edited assumptions. The narration below still describes the saved run."}
        </p>
      )}
      <Narration
        key={narrationVersion}
        simulationId={simulationId}
        initial={narrationVersion === 0 ? initialNarration : null}
      />
      <FlagList flags={shown.flags} />
      <BranchCards branches={shown.branches} />
      <AssumptionsPanel
        parameters={parameters}
        onChange={setParameters}
        dirty={dirty && !invalid}
        onSave={save}
        saving={saving}
      />
      {saveError && <p className="text-sm text-red-600">{saveError}</p>}
    </div>
  );
}
