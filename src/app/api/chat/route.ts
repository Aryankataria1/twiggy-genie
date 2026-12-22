import { convertToModelMessages, createUIMessageStreamResponse, isStepCount, streamText, toUIMessageStream, type UIMessage } from "ai";
import { genieSetup, hasLlmKey } from "@/lib/agent/genie";
import type { Turn } from "@/lib/agent/intent";
import { authenticate } from "@/lib/auth";
import { json, readJson } from "@/lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** UI messages → the normalised turns the code gate reads. */
function toTurns(messages: UIMessage[]): Turn[] {
  const turns: Turn[] = [];
  for (const m of messages) {
    for (const part of m.parts) {
      if (part.type === "text") {
        if (m.role === "user") turns.push({ role: "user", text: part.text });
        else if (m.role === "assistant") turns.push({ role: "assistant", text: part.text });
      } else if (part.type.startsWith("tool-") && m.role === "assistant") {
        const p = part as { type: string; state?: string; output?: unknown };
        if (p.state === "output-available") turns.push({ role: "tool", name: part.type.slice(5), output: p.output });
      }
    }
  }
  return turns;
}

export async function POST(req: Request) {
  const user = await authenticate(req);
  if (!user) return json({ error: "Sign in first." }, { status: 401 });
  if (!hasLlmKey())
    return json({ error: "No LLM key configured. Set GOOGLE_GENERATIVE_AI_API_KEY (or OPENAI_COMPAT_API_KEY) in .env." }, { status: 503 });

  const { messages } = await readJson<{ messages: UIMessage[] }>(req);
  if (!Array.isArray(messages) || messages.length === 0) return json({ error: "messages required" }, { status: 400 });
  const recent = messages.slice(-40);

  const { model, instructions, tools } = await genieSetup(user, toTurns(recent));
  const result = streamText({
    model,
    instructions,
    messages: await convertToModelMessages(recent),
    tools,
    stopWhen: isStepCount(10),
    temperature: 0.2,
  });

  return createUIMessageStreamResponse({
    stream: toUIMessageStream({
      stream: result.stream,
      onError: (e) => {
        console.error("[genie]", e);
        return "Genie hit an error talking to the model. Please try again.";
      },
    }),
  });
}
