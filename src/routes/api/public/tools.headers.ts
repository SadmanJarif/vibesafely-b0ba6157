import { createFileRoute } from "@tanstack/react-router";
import { safeFetch } from "@/lib/ssrf-guard";

export const Route = createFileRoute("/api/public/tools/headers")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const url = new URL(request.url).searchParams.get("url");
        if (!url) return new Response("missing url", { status: 400 });
        try {
          const res = await safeFetch(url, { method: "GET" });
          const headers: Record<string, string> = {};
          res.headers.forEach((v, k) => { headers[k.toLowerCase()] = v; });
          return Response.json({ ...headers, __status: res.status });
        } catch (e: any) {
          return new Response(e?.message ?? "fetch failed", { status: 400 });
        }
      },
    },
  },
});