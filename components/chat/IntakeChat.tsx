"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";

interface ChatTurn {
  role: "user" | "assistant";
  content: string;
}

type Phase = "chatting" | "streaming" | "simulating" | "error";

export function IntakeChat({
  templateId,
  greeting,
  placeholder,
}: {
  templateId: string;
  greeting: string;
  placeholder: string;
}) {
  const router = useRouter();
  const [turns, setTurns] = useState<ChatTurn[]>([
    { role: "assistant", content: greeting },
  ]);
  const [input, setInput] = useState("");
  const [phase, setPhase] = useState<Phase>("chatting");
  const [error, setError] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [turns, phase]);

  async function runSimulation(parameters: unknown, transcript: ChatTurn[]) {
    setPhase("simulating");
    const res = await fetch("/api/simulate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ templateId, parameters, transcript }),
    });
    if (res.status === 402) {
      router.push("/upgrade");
      return;
    }
    if (!res.ok) {
      setError("The simulation failed to run. Please try again.");
      setPhase("error");
      return;
    }
    const { id } = await res.json();
    router.push(`/simulations/${id}`);
  }

  async function send() {
    const text = input.trim();
    if (!text || phase === "streaming" || phase === "simulating") return;
    setInput("");
    setError(null);

    const history: ChatTurn[] = [...turns, { role: "user", content: text }];
    setTurns([...history, { role: "assistant", content: "" }]);
    setPhase("streaming");

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          templateId,
          // Greeting is client-side scaffolding; the model gets real turns only.
          messages: history.slice(1),
        }),
      });
      if (!res.ok || !res.body) throw new Error("chat failed");

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let assistantText = "";
      let parameters: unknown = null;

      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";
        for (const line of lines) {
          if (!line.trim()) continue;
          const event = JSON.parse(line);
          if (event.type === "text") {
            assistantText += event.text;
            setTurns([
              ...history,
              { role: "assistant", content: assistantText },
            ]);
          } else if (event.type === "parameters") {
            parameters = event.parameters;
          } else if (event.type === "error") {
            throw new Error(event.message);
          }
        }
      }

      const finalTranscript: ChatTurn[] = [
        ...history,
        { role: "assistant", content: assistantText },
      ];
      if (parameters) {
        await runSimulation(parameters, finalTranscript.slice(1));
      } else {
        setPhase("chatting");
      }
    } catch (err) {
      setError(
        err instanceof Error && err.message !== "chat failed"
          ? err.message
          : "Something went wrong. Please try again."
      );
      setTurns(turns); // drop the empty assistant bubble
      setPhase("error");
    }
  }

  const busy = phase === "streaming" || phase === "simulating";

  return (
    <div className="flex h-full flex-col">
      <div className="flex-1 space-y-4 overflow-y-auto px-1 py-4">
        {turns.map((turn, i) => (
          <div
            key={i}
            className={turn.role === "user" ? "flex justify-end" : "flex"}
          >
            <div
              className={
                turn.role === "user"
                  ? "max-w-[85%] rounded-2xl rounded-br-md bg-brand-600 px-4 py-2.5 text-sm text-white"
                  : "max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-bl-md bg-white px-4 py-2.5 text-sm text-slate-800 shadow-sm ring-1 ring-slate-200"
              }
            >
              {turn.content ||
                (phase === "streaming" && i === turns.length - 1 ? (
                  <span className="inline-flex gap-1">
                    <Dot /> <Dot delay="150ms" /> <Dot delay="300ms" />
                  </span>
                ) : (
                  turn.content
                ))}
            </div>
          </div>
        ))}

        {phase === "simulating" && (
          <div className="flex items-center gap-2 px-2 text-sm text-brand-700">
            <svg className="h-4 w-4 animate-spin" viewBox="0 0 24 24" fill="none">
              <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3" className="opacity-25" />
              <path d="M22 12a10 10 0 0 1-10 10" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
            </svg>
            Building your model and running 36-month scenarios…
          </div>
        )}
        {error && <p className="px-2 text-sm text-red-600">{error}</p>}
        <div ref={bottomRef} />
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          send();
        }}
        className="border-t border-slate-200 bg-white p-3"
      >
        <div className="flex gap-2">
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={placeholder}
            disabled={busy}
            autoFocus
            className="flex-1 rounded-xl border border-slate-300 px-4 py-2.5 text-sm focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500 disabled:bg-slate-50"
          />
          <button
            type="submit"
            disabled={busy || !input.trim()}
            className="rounded-xl bg-brand-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-40"
          >
            Send
          </button>
        </div>
      </form>
    </div>
  );
}

function Dot({ delay = "0ms" }: { delay?: string }) {
  return (
    <span
      className="h-1.5 w-1.5 animate-bounce rounded-full bg-slate-400"
      style={{ animationDelay: delay }}
    />
  );
}
