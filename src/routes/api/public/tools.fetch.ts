import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/public/tools/fetch")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const url = new URL(request.url).searchParams.get("url");
        if (!url) return new Response("missing url", { status: 400 });
        try {
          const parsed = new URL(url);
          if (!/^https?:$/.test(parsed.protocol)) return new Response("bad protocol", { status: 400 });
          const res = await fetch(parsed.toString(), { redirect: "follow" });
          if (!res.ok) return new Response(`upstream ${res.status}`, { status: 502 });
          const buf = await res.arrayBuffer();
          if (buf.byteLength > 5 * 1024 * 1024) return new Response("too large", { status: 413 });
          return new Response(buf, {
            headers: {
              "content-type": res.headers.get("content-type") ?? "application/octet-stream",
              "access-control-allow-origin": "*",
            },
          });
        } catch (e: any) {
          return new Response(e?.message ?? "fetch failed", { status: 502 });
        }
      },
    },
  },
});