import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/public/tools/headers")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const url = new URL(request.url).searchParams.get("url");
        if (!url) return new Response("missing url", { status: 400 });
        try {
          const parsed = new URL(url);
          if (!/^https?:$/.test(parsed.protocol)) return new Response("bad protocol", { status: 400 });
          const res = await fetch(parsed.toString(), { method: "GET", redirect: "follow" });
          const headers: Record<string, string> = {};
          res.headers.forEach((v, k) => { headers[k.toLowerCase()] = v; });
          return Response.json({ ...headers, __status: res.status });
        } catch (e: any) {
          return new Response(e?.message ?? "fetch failed", { status: 502 });
        }
      },
    },
  },
});