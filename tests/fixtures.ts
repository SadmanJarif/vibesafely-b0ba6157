// Fixture HTTP responses for scanner regression tests. Each fixture is keyed
// by URL; the mocked fetch in scanner.test.ts looks up the key and returns a
// Response. Add a new fixture + assertion when you ship a new detection so we
// catch regressions before they hit real users.

export type Fixture = {
  status?: number;
  headers?: Record<string, string>;
  body?: string;
};

export type FixtureMap = Record<string, Fixture>;

// ── Reusable bodies ─────────────────────────────────────────────────────────

const ANON_JWT =
  // role=anon — must NOT be flagged
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9." +
  // {"iss":"supabase","role":"anon"}
  "eyJpc3MiOiJzdXBhYmFzZSIsInJvbGUiOiJhbm9uIn0." +
  "sig_anon_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx";

const SERVICE_ROLE_JWT =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9." +
  // {"iss":"supabase","role":"service_role"}
  "eyJpc3MiOiJzdXBhYmFzZSIsInJvbGUiOiJzZXJ2aWNlX3JvbGUifQ." +
  "sig_service_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxx";

export const FIXTURE_SECRETS = { ANON_JWT, SERVICE_ROLE_JWT };

// ── Sites ───────────────────────────────────────────────────────────────────

// "vulnerable" site: HTTP, missing headers, exposed Stripe key + service_role
// JWT, exposed .env, mixed content, server fingerprint.
export const vulnerableSite: FixtureMap = {
  "http://vuln.test/": {
    status: 200,
    headers: { "content-type": "text/html", server: "nginx/1.18.0", "x-powered-by": "Express 4.17.1" },
    body: `<!doctype html><html><head>
      <script src="/app.js"></script>
      <img src="http://insecure.example.com/tracker.gif">
    </head><body>
      <p>Stripe key: sk_live_AAAAAAAAAAAAAAAAAAAAAAAA</p>
      <p>GitHub: ghp_AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA</p>
      <p>Service role: ${SERVICE_ROLE_JWT}</p>
      <p>Anon (safe): ${ANON_JWT}</p>
    </body></html>`,
  },
  "http://vuln.test/app.js": { status: 200, body: "console.log('ok')" },
  "http://vuln.test/.env": {
    status: 200,
    headers: { "content-type": "text/plain" },
    body: "DATABASE_URL=postgres://prod\nSTRIPE_SECRET=sk_live_xxx",
  },
  "http://vuln.test/robots.txt": { status: 200, body: "User-agent: *\nDisallow: /admin\n" },
};

// "secure" site: HTTPS, all headers present, no secrets, no .env.
export const secureSite: FixtureMap = {
  "https://secure.test/": {
    status: 200,
    headers: {
      "content-type": "text/html",
      "content-security-policy": "default-src 'self'",
      "strict-transport-security": "max-age=31536000; includeSubDomains; preload",
      "x-content-type-options": "nosniff",
      "x-frame-options": "DENY",
      "referrer-policy": "no-referrer",
      "permissions-policy": "geolocation=()",
    },
    body: `<!doctype html><html><body>
      <p>Public anon JWT (safe): ${ANON_JWT}</p>
      <p>Tailwind constant: SECRET="aaaaaaaaaaaaaaaaaaaaaaaa"</p>
      <svg xmlns="http://www.w3.org/2000/svg"></svg>
    </body></html>`,
  },
  "https://secure.test/robots.txt": { status: 404 },
  "https://secure.test/.well-known/security.txt": {
    status: 200,
    body: "Contact: mailto:security@secure.test\n",
  },
};

// Deep-scan target: weak CSP, weak HSTS, open redirect, GraphQL introspection,
// sourcemap exposed, reflected XSS canary.
export const deepBadSite: FixtureMap = {
  "https://deep.test/": {
    status: 200,
    headers: {
      "content-type": "text/html",
      "content-security-policy": "default-src *; script-src 'self' 'unsafe-inline' 'unsafe-eval'",
      "strict-transport-security": "max-age=3600",
      "set-cookie": "sid=abc; Path=/",
    },
    body: `<!doctype html><html><body>
      <script src="/bundle.js"></script>
      <form method="post" action="/transfer"><input name="to"><button>Send</button></form>
    </body></html>`,
  },
  "https://deep.test/bundle.js": { status: 200, body: "console.log(1)//# sourceMappingURL=bundle.js.map" },
  "https://deep.test/bundle.js.map": {
    status: 200,
    body: '{"version":3,"sources":["src/app.ts"],"mappings":"AAAA"}',
  },
  "https://deep.test/graphql": {
    // POST handled by url match — we ignore method in the mock
    status: 200,
    body: '{"data":{"__schema":{"types":[{"name":"Query"}]}}}',
  },
};

// Deep bundle-leak target: a Next.js-style app whose bundle ships a source
// map with sourcesContent embedding a service_role JWT — the real-world
// pattern the deep bundle-leak engine catches.
export const deepBundleLeakSite: FixtureMap = {
  "https://leak.test/": {
    status: 200,
    headers: {
      "content-type": "text/html",
      "content-security-policy": "default-src 'self'",
      "strict-transport-security": "max-age=31536000",
    },
    body: `<!doctype html><html><head>
      <script src="/_next/static/chunks/app.js"></script>
      <script id="__NEXT_DATA__">{"props":{}}</script>
    </head><body><p>ok</p></body></html>`,
  },
  "https://leak.test/_next/static/chunks/app.js": {
    status: 200,
    headers: { "content-type": "application/javascript" },
    body: "console.log('bundled');\n//# sourceMappingURL=app.js.map",
  },
  "https://leak.test/_next/static/chunks/app.js.map": {
    status: 200,
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      version: 3,
      sources: ["src/lib/supabase-admin.ts"],
      sourcesContent: [
        `// leaked build-time source\nconst SUPABASE_SERVICE_ROLE_KEY = "${SERVICE_ROLE_JWT}";\nexport default SUPABASE_SERVICE_ROLE_KEY;\n`,
      ],
      mappings: "AAAA",
    }),
  },
  "https://leak.test/robots.txt": { status: 404 },
};
