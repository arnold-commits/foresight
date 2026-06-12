import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { AppHeader } from "@/components/AppHeader";
import { IntakeChat } from "@/components/chat/IntakeChat";
import { TEMPLATES, isTemplateId } from "@/lib/agents/templates";

export const dynamic = "force-dynamic";

const GREETINGS: Record<string, string> = {
  scorp_election:
    "Let's figure out whether an S-corp election makes sense for you. To start: roughly what's your business netting per year, after expenses?",
  hiring:
    "Let's model this hire. Tell me about the role — what would they do, and what were you thinking of paying per month?",
  equipment_purchase:
    "Let's see whether this purchase pays for itself. What are you buying, and what does it cost?",
  price_increase:
    "Let's stress-test a price change. What do you charge today, and what are you thinking of moving to?",
  free_form:
    "Tell me about the decision you're weighing — in your own words, like you'd explain it to a friend. I'll figure out what numbers we need.",
};

export default async function IntakePage({
  params,
}: {
  params: { templateId: string };
}) {
  if (!isTemplateId(params.templateId)) notFound();
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const template = TEMPLATES[params.templateId];

  return (
    <div className="flex h-screen flex-col">
      <AppHeader email={user.email} />
      <div className="mx-auto flex w-full max-w-2xl flex-1 flex-col overflow-hidden px-4">
        <div className="flex items-center justify-between py-3">
          <div>
            <h1 className="font-semibold">{template.label}</h1>
            <p className="text-xs text-slate-400">
              A few quick questions, then a 36-month simulation
            </p>
          </div>
          <Link href="/new" className="text-sm text-slate-400 hover:text-slate-700">
            Change
          </Link>
        </div>
        <div className="flex-1 overflow-hidden rounded-t-2xl border border-b-0 border-slate-200 bg-slate-50">
          <IntakeChat
            templateId={template.id}
            greeting={GREETINGS[template.id]}
            placeholder={template.examplePrompt}
          />
        </div>
      </div>
    </div>
  );
}
