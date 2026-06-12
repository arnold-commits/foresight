"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Streams the narrator's verdict. The narration explains engine output only —
 * every number it cites was computed deterministically.
 */
export function Narration({
  simulationId,
  initial,
}: {
  simulationId: string;
  initial: string | null;
}) {
  const [text, setText] = useState(initial ?? "");
  const [status, setStatus] = useState<"idle" | "streaming" | "done" | "error">(
    initial ? "done" : "idle"
  );
  const started = useRef(false);

  useEffect(() => {
    if (initial || started.current) return;
    started.current = true;
    (async () => {
      setStatus("streaming");
      try {
        const res = await fetch("/api/narrate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ simulationId }),
        });
        if (!res.ok || !res.body) throw new Error();
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          setText((t) => t + decoder.decode(value, { stream: true }));
        }
        setStatus("done");
      } catch {
        setStatus("error");
      }
    })();
  }, [simulationId, initial]);

  return (
    <div className="rounded-2xl border border-brand-200 bg-brand-50/50 p-5">
      <p className="text-xs font-semibold uppercase tracking-wide text-brand-700">
        The read
      </p>
      {status === "error" ? (
        <p className="mt-2 text-sm text-slate-500">
          The narration couldn&apos;t load — the numbers above stand on their
          own. Refresh to retry.
        </p>
      ) : text ? (
        <Markdownish text={text} />
      ) : (
        <p className="mt-2 animate-pulse text-sm text-slate-400">
          Reading your scenarios…
        </p>
      )}
    </div>
  );
}

/** Minimal markdown: paragraphs + **bold**. Keeps the bundle dependency-free. */
function Markdownish({ text }: { text: string }) {
  const paragraphs = text.split(/\n{2,}/);
  return (
    <div className="mt-2 space-y-3 text-sm leading-relaxed text-slate-700">
      {paragraphs.map((p, i) => (
        <p key={i}>
          {p.split(/(\*\*[^*]+\*\*)/g).map((part, j) =>
            part.startsWith("**") && part.endsWith("**") ? (
              <strong key={j} className="text-slate-900">
                {part.slice(2, -2)}
              </strong>
            ) : (
              <span key={j}>{part}</span>
            )
          )}
        </p>
      ))}
    </div>
  );
}
