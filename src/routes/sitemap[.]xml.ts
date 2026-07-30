import { createFileRoute } from "@tanstack/react-router";
import type {} from "@tanstack/react-start";

const BASE_URL = "https://vibesafely.lovable.app";

const paths = [
  "/",
  "/pricing",
  "/scan",
  "/roast",
  "/launch-board",
  "/auth",
  "/responsible-use",
  "/contact",
  "/tools",
  "/tools/base64",
  "/tools/breach",
  "/tools/cors",
  "/tools/csp",
  "/tools/dns",
  "/tools/email",
  "/tools/hash",
  "/tools/jwt",
  "/tools/password",
  "/tools/secrets",
  "/tools/security-txt",
  "/tools/sri",
  "/tools/ssl",
  "/guides/is-lovable-secure",
  "/guides/supabase-rls-fix",
  "/privacy",
  "/terms",
  "/scan-policy",
  "/cookies",
];

export const Route = createFileRoute("/sitemap.xml")({
  server: {
    handlers: {
      GET: async () => {
        const urls = paths
          .map(
            (p) =>
              `  <url><loc>${BASE_URL}${p}</loc><changefreq>weekly</changefreq></url>`,
          )
          .join("\n");
        const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>`;
        return new Response(xml, {
          headers: {
            "Content-Type": "application/xml",
            "Cache-Control": "public, max-age=3600",
          },
        });
      },
    },
  },
});