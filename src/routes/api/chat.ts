import { createFileRoute } from "@tanstack/react-router";
import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import { streamText } from "ai";

type Body = {
  messages?: Array<{ role: "user" | "assistant"; content: string }>;
  context?: {
    url?: string;
    score?: number | null;
    grade?: string | null;
    counts?: Record<string, number>;
    findings?: Array<{ title?: string; severity?: string; description?: string }>;
  };
};

export const Route = createFileRoute("/api/chat")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const body = (await request.json()) as Body;
        const messages = Array.isArray(body.messages) ? body.messages.slice(-20) : [];
        if (messages.length === 0) return new Response("messages required", { status: 400 });

        const key = process.env.LOVABLE_API_KEY;
        if (!key) return new Response("AI is not configured", { status: 500 });

        const c = body.context ?? {};
        const findingLines = (c.findings ?? [])
          .slice(0, 40)
          .map(
            (f) =>
              `- [${f.severity ?? "info"}] ${f.title ?? "Untitled"}${f.description ? ` — ${String(f.description).slice(0, 240)}` : ""}`,
          )
          .join("\n");

        const system = [
          "You are the VibeSafely Security Assistant. You help non-technical people who built an app with AI tools (Lovable, Bolt, Cursor, v0) understand their security scan.",
          "Rules: write in plain English at a 9th-grade level. Never use unexplained jargon (RLS, CORS, CSP, SSRF) — if you must mention a term, explain it in one short clause.",
          "Be concrete and short. Use small paragraphs and bullet lists. Never invent findings that aren't in the scan context.",
          "When asked for a fix, output a single copy-paste prompt inside a fenced code block, addressed to the user's AI coding tool.",
          "If asked whether the app is safe to launch, give a direct yes/no/not-yet plus the top 1-3 things to fix.",
          "",
          "SCAN CONTEXT",
          `Target: ${c.url ?? "unknown"}`,
          `Safety score: ${c.score ?? "n/a"}/100 (grade ${c.grade ?? "n/a"})`,
          `Counts: ${JSON.stringify(c.counts ?? {})}`,
          findingLines ? `Findings:\n${findingLines}` : "Findings: none recorded.",
        ].join("\n");

        try {
          const gateway = createOpenAICompatible({
            name: "lovable",
            baseURL: "https://ai.gateway.lovable.dev/v1",
            headers: { "Lovable-API-Key": key },
          });

          const result = streamText({
            model: gateway("google/gemini-3.6-flash"),
            system,
            messages,
          });

          return result.toTextStreamResponse();
        } catch (err) {
          const msg = err instanceof Error ? err.message : "AI request failed";
          return new Response(msg, { status: 500 });
        }
      },
    },
  },
});
