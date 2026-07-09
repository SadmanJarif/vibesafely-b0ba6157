import { describe, it, expect } from "vitest";
import { execFileSync } from "child_process";

/**
 * Row-Level Security regression tests for the two tables that back
 * Milestone 3's public trust surface: `trust_slugs` and `scan_shares`.
 *
 * These run against the live database using the sandbox's psql
 * credentials. Every scenario runs inside a transaction that always
 * ROLLBACKs, so no fixture data survives. If psql credentials aren't
 * available (CI without DB access) the suite skips.
 *
 * We validate two things:
 *   1. Policy definitions in pg_policies match the security model
 *      documented in SECURITY.md / API.md.
 *   2. Live enforcement — INSERT/UPDATE/DELETE as roles `anon` and
 *      `authenticated` (with a synthesised JWT sub claim) behaves as
 *      the policies say.
 */

const HAS_PG =
  !!process.env.PGHOST &&
  !!process.env.PGUSER &&
  !!process.env.PGDATABASE;

function psql(sql: string): string {
  try {
    return execFileSync("psql", ["-tAX", "-v", "ON_ERROR_STOP=1", "-c", sql], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    });
  } catch (e) {
    const err = e as { stderr?: Buffer | string; stdout?: Buffer | string; message: string };
    const stderr = typeof err.stderr === "string" ? err.stderr : err.stderr?.toString() ?? "";
    const stdout = typeof err.stdout === "string" ? err.stdout : err.stdout?.toString() ?? "";
    throw new Error(`psql failed: ${err.message}\nSTDERR: ${stderr}\nSTDOUT: ${stdout}`);
  }
}

/**
 * Run a SQL script that MUST end in ROLLBACK. We reject scripts that
 * don't so a copy/paste mistake can't accidentally mutate live data.
 */
function runRollbackScript(sql: string): string {
  const normalized = sql.trim().toLowerCase();
  if (!normalized.startsWith("begin")) {
    throw new Error("Script must start with BEGIN");
  }
  if (!/\brollback\s*;?\s*$/i.test(sql.trim())) {
    throw new Error("Script must end with ROLLBACK (safety)");
  }
  try {
    return execFileSync("psql", ["-tAX", "-v", "ON_ERROR_STOP=0"], {
      encoding: "utf8",
      input: sql,
      stdio: ["pipe", "pipe", "pipe"],
    });
  } catch (e) {
    const err = e as { stderr?: Buffer | string; stdout?: Buffer | string };
    return (
      (typeof err.stdout === "string" ? err.stdout : err.stdout?.toString() ?? "") +
      "\n--STDERR--\n" +
      (typeof err.stderr === "string" ? err.stderr : err.stderr?.toString() ?? "")
    );
  }
}

describe.skipIf(!HAS_PG)("trust_slugs & scan_shares — RLS policy definitions", () => {
  it("has RLS enabled on both tables", () => {
    const out = psql(
      "SELECT relname || ':' || CASE WHEN relrowsecurity THEN '1' ELSE '0' END FROM pg_class " +
        "WHERE relnamespace = 'public'::regnamespace " +
        "AND relname IN ('trust_slugs','scan_shares') ORDER BY relname;",
    )
      .trim()
      .split("\n");
    expect(out).toEqual(["scan_shares:1", "trust_slugs:1"]);
  });

  it("trust_slugs: public SELECT, INSERT gated by owner + pro role, UPDATE/DELETE owner-only", () => {
    const rows = psql(
      "SELECT cmd || '|' || array_to_string(roles, ',') || '|' || " +
        "regexp_replace(coalesce(qual,'') || ' ~ ' || coalesce(with_check,''), E'\\\\s+', ' ', 'g') " +
        "FROM pg_policies WHERE schemaname='public' AND tablename='trust_slugs' ORDER BY cmd;",
    )
      .trim()
      .split("\n");

    // SELECT — public read for anon + authenticated, qual = true
    expect(rows.find((r) => r.startsWith("SELECT|"))).toMatch(
      /^SELECT\|anon,authenticated\|true ~ $/,
    );
    // INSERT — with_check must require owner AND (pro role or admin)
    const insert = rows.find((r) => r.startsWith("INSERT|"));
    expect(insert).toBeDefined();
    expect(insert).toContain("authenticated");
    expect(insert).toContain("auth.uid() = user_id");
    expect(insert).toContain("has_role(auth.uid(), 'pro'");
    // UPDATE / DELETE — owner-only
    expect(rows.find((r) => r.startsWith("UPDATE|"))).toContain("auth.uid() = user_id");
    expect(rows.find((r) => r.startsWith("DELETE|"))).toContain("auth.uid() = user_id");
  });

  it("scan_shares: no public SELECT, INSERT restricted to creator of the owning scan", () => {
    const rows = psql(
      "SELECT cmd || '|' || array_to_string(roles, ',') || '|' || " +
        "regexp_replace(coalesce(qual,'') || ' ~ ' || coalesce(with_check,''), E'\\\\s+', ' ', 'g') " +
        "FROM pg_policies WHERE schemaname='public' AND tablename='scan_shares' ORDER BY cmd;",
    )
      .trim()
      .split("\n");

    // No anon policy at all — anon cannot read share tokens.
    for (const r of rows) {
      expect(r).not.toMatch(/\banon\b/);
    }
    const insert = rows.find((r) => r.startsWith("INSERT|"))!;
    expect(insert).toContain("auth.uid() = created_by");
    // Must cross-check the scan is owned by the same user.
    expect(insert.toLowerCase()).toContain("scans");
    expect(insert).toContain("s.user_id = auth.uid()");

    for (const cmd of ["SELECT", "UPDATE", "DELETE"] as const) {
      const row = rows.find((r) => r.startsWith(`${cmd}|`))!;
      expect(row).toContain("auth.uid() = created_by");
    }
  });

  it("required GRANTs are in place for both tables", () => {
    // Ask Postgres for every relevant (role, table, priv) permission in a
    // single round-trip — 17 psql calls exceed the vitest test timeout.
    const grants = psql(
      `SELECT string_agg(
         r || '|' || t || '|' || p || '=' ||
           CASE WHEN has_table_privilege(r, 'public.' || t, p) THEN '1' ELSE '0' END,
         E'\\n'
       )
       FROM (VALUES ('anon'),('authenticated'),('service_role')) roles(r)
       CROSS JOIN (VALUES ('trust_slugs'),('scan_shares')) tables(t)
       CROSS JOIN (VALUES ('SELECT'),('INSERT'),('UPDATE'),('DELETE')) privs(p);`,
    );

    // trust_slugs is publicly readable → anon SELECT grant is required so
    // the public SELECT policy has anything to satisfy.
    expect(grants).toContain("anon|trust_slugs|SELECT=1");
    // Both tables must be reachable by authenticated + service_role — the
    // Data API cannot see them without these grants regardless of RLS.
    for (const t of ["trust_slugs", "scan_shares"]) {
      for (const priv of ["SELECT", "INSERT", "UPDATE", "DELETE"]) {
        expect(grants).toContain(`authenticated|${t}|${priv}=1`);
        expect(grants).toContain(`service_role|${t}|${priv}=1`);
      }
    }
    // NOTE: anon may or may not carry a SELECT grant on scan_shares — the
    // security guarantee (anon cannot read shares) comes from the *absence
    // of any anon policy*, asserted in the policy-shape test above.
  });
});

/**
 * Live enforcement — run a single scripted transaction that exercises
 * each policy from anon and two authenticated identities, then ROLLBACK.
 * We drive `auth.uid()` by setting `request.jwt.claims` and switching to
 * the `authenticated` role for each phase.
 *
 * We piggy-back on real (existing) users so we don't have to insert into
 * auth.users (permission-denied on the pooler role). All writes rollback.
 */
describe.skipIf(!HAS_PG)("trust_slugs & scan_shares — live RLS enforcement", () => {
  // Live RLS enforcement requires the connection role to be a member of
  // `anon` and `authenticated` (so `SET LOCAL ROLE ...` succeeds). On the
  // Supabase pooler this is true for the `postgres` role; the isolated
  // sandbox `sandbox_exec` role is not a member, so we skip cleanly there.
  const canSwitchRoles = (() => {
    try {
      const out = psql(
        "SELECT pg_has_role('anon','MEMBER') AND pg_has_role('authenticated','MEMBER');",
      ).trim();
      return out === "t";
    } catch {
      return false;
    }
  })();

  // Pick two real users; owner A must own at least one complete scan.
  const bootstrap = !canSwitchRoles ? null : (() => {
    try {
      const out = psql(
        "WITH a AS (SELECT user_id, id AS scan_id FROM public.scans WHERE status='complete' ORDER BY finished_at DESC NULLS LAST LIMIT 1) " +
          "SELECT a.user_id::text || '|' || a.scan_id::text || '|' || " +
          "(SELECT user_id::text FROM public.profiles WHERE user_id <> a.user_id LIMIT 1) FROM a;",
      ).trim();
      const [userA, scanA, userB] = out.split("|");
      if (!userA || !scanA || !userB) return null;
      return { userA, scanA, userB };
    } catch {
      return null;
    }
  })();

  it.skipIf(!bootstrap)("enforces owner-only writes and rejects non-pro slug creation", () => {
    const { userA, scanA, userB } = bootstrap!;

    // Single scripted transaction. We probe each expected outcome and print
    // a marker line the test parses. SAVEPOINT lets an expected-failure
    // statement abort without aborting the whole transaction.
    const sql = `
BEGIN;

-- Seed a slug owned by A (as bypass-RLS connection role) so we can test
-- UPDATE/DELETE authorization against it.
INSERT INTO public.trust_slugs (user_id, host, slug)
VALUES ('${userA}', 'rls-test.example', 'rls-test-slug');

-- ─── anon: can SELECT public slug rows ──────────────────────────────
SAVEPOINT sp;
SET LOCAL role anon;
SELECT 'anon_select:' || count(*)::text FROM public.trust_slugs WHERE slug='rls-test-slug';
ROLLBACK TO SAVEPOINT sp;

-- ─── anon: cannot INSERT a slug ─────────────────────────────────────
SAVEPOINT sp;
SET LOCAL role anon;
DO $$ BEGIN
  INSERT INTO public.trust_slugs (user_id, host, slug)
  VALUES ('${userA}', 'anon-attempt.example', 'anon-attempt');
  RAISE NOTICE 'anon_insert:ALLOWED';
EXCEPTION WHEN insufficient_privilege OR others THEN
  RAISE NOTICE 'anon_insert:DENIED';
END $$;
ROLLBACK TO SAVEPOINT sp;

-- ─── user B (no pro): cannot INSERT slug for themselves ─────────────
SAVEPOINT sp;
SET LOCAL role authenticated;
SET LOCAL request.jwt.claims TO '{"sub":"${userB}","role":"authenticated"}';
DO $$ BEGIN
  INSERT INTO public.trust_slugs (user_id, host, slug)
  VALUES ('${userB}', 'b-attempt.example', 'b-attempt');
  RAISE NOTICE 'b_insert_no_pro:ALLOWED';
EXCEPTION WHEN insufficient_privilege OR others THEN
  RAISE NOTICE 'b_insert_no_pro:DENIED';
END $$;
ROLLBACK TO SAVEPOINT sp;

-- Grant B the 'pro' role for the next probe.
INSERT INTO public.user_roles (user_id, role) VALUES ('${userB}', 'pro')
  ON CONFLICT DO NOTHING;

-- ─── user B (pro): can INSERT slug for themselves ───────────────────
SAVEPOINT sp;
SET LOCAL role authenticated;
SET LOCAL request.jwt.claims TO '{"sub":"${userB}","role":"authenticated"}';
DO $$ BEGIN
  INSERT INTO public.trust_slugs (user_id, host, slug)
  VALUES ('${userB}', 'b-pro.example', 'b-pro-slug');
  RAISE NOTICE 'b_insert_pro:ALLOWED';
EXCEPTION WHEN others THEN
  RAISE NOTICE 'b_insert_pro:DENIED';
END $$;
ROLLBACK TO SAVEPOINT sp;

-- ─── user B (pro): cannot INSERT slug OWNED BY A ────────────────────
SAVEPOINT sp;
SET LOCAL role authenticated;
SET LOCAL request.jwt.claims TO '{"sub":"${userB}","role":"authenticated"}';
DO $$ BEGIN
  INSERT INTO public.trust_slugs (user_id, host, slug)
  VALUES ('${userA}', 'b-forges-a.example', 'b-forges-a');
  RAISE NOTICE 'b_forges_a:ALLOWED';
EXCEPTION WHEN others THEN
  RAISE NOTICE 'b_forges_a:DENIED';
END $$;
ROLLBACK TO SAVEPOINT sp;

-- ─── user B: cannot UPDATE or DELETE A's slug ───────────────────────
SAVEPOINT sp;
SET LOCAL role authenticated;
SET LOCAL request.jwt.claims TO '{"sub":"${userB}","role":"authenticated"}';
WITH u AS (UPDATE public.trust_slugs SET host='hijacked' WHERE slug='rls-test-slug' RETURNING 1)
  SELECT 'b_update_a:' || count(*)::text FROM u;
WITH d AS (DELETE FROM public.trust_slugs WHERE slug='rls-test-slug' RETURNING 1)
  SELECT 'b_delete_a:' || count(*)::text FROM d;
ROLLBACK TO SAVEPOINT sp;

-- ─── user A: can UPDATE and DELETE own slug ─────────────────────────
SAVEPOINT sp;
SET LOCAL role authenticated;
SET LOCAL request.jwt.claims TO '{"sub":"${userA}","role":"authenticated"}';
WITH u AS (UPDATE public.trust_slugs SET host='rls-test.example' WHERE slug='rls-test-slug' RETURNING 1)
  SELECT 'a_update_own:' || count(*)::text FROM u;
WITH d AS (DELETE FROM public.trust_slugs WHERE slug='rls-test-slug' RETURNING 1)
  SELECT 'a_delete_own:' || count(*)::text FROM d;
ROLLBACK TO SAVEPOINT sp;

-- ─── scan_shares: user B cannot create a share for A's scan ─────────
SAVEPOINT sp;
SET LOCAL role authenticated;
SET LOCAL request.jwt.claims TO '{"sub":"${userB}","role":"authenticated"}';
DO $$ BEGIN
  INSERT INTO public.scan_shares (scan_id, token, created_by, expires_at)
  VALUES ('${scanA}', 'tok-b-forges', '${userB}', now() + interval '7 days');
  RAISE NOTICE 'b_share_a_scan:ALLOWED';
EXCEPTION WHEN others THEN
  RAISE NOTICE 'b_share_a_scan:DENIED';
END $$;
ROLLBACK TO SAVEPOINT sp;

-- ─── scan_shares: user A can create a share for their own scan ──────
SAVEPOINT sp;
SET LOCAL role authenticated;
SET LOCAL request.jwt.claims TO '{"sub":"${userA}","role":"authenticated"}';
DO $$ BEGIN
  INSERT INTO public.scan_shares (scan_id, token, created_by, expires_at)
  VALUES ('${scanA}', 'tok-a-own', '${userA}', now() + interval '7 days');
  RAISE NOTICE 'a_share_own_scan:ALLOWED';
EXCEPTION WHEN others THEN
  RAISE NOTICE 'a_share_own_scan:DENIED';
END $$;
ROLLBACK TO SAVEPOINT sp;

-- ─── scan_shares: anon cannot SELECT share rows ─────────────────────
INSERT INTO public.scan_shares (scan_id, token, created_by, expires_at)
VALUES ('${scanA}', 'tok-secret', '${userA}', now() + interval '7 days');
SAVEPOINT sp;
SET LOCAL role anon;
SELECT 'anon_share_select:' || count(*)::text FROM public.scan_shares WHERE token='tok-secret';
ROLLBACK TO SAVEPOINT sp;

-- ─── scan_shares: user B cannot SELECT A's shares ───────────────────
SAVEPOINT sp;
SET LOCAL role authenticated;
SET LOCAL request.jwt.claims TO '{"sub":"${userB}","role":"authenticated"}';
SELECT 'b_share_select:' || count(*)::text FROM public.scan_shares WHERE token='tok-secret';
ROLLBACK TO SAVEPOINT sp;

ROLLBACK;
`;

    const out = runRollbackScript(sql);

    // Extract every marker line — psql emits NOTICE to stderr and SELECT
    // results to stdout; we captured both.
    const markers = new Map<string, string>();
    for (const line of out.split("\n")) {
      const m = line.match(/([a-z_]+):(ALLOWED|DENIED|\d+)/);
      if (m) markers.set(m[1], m[2]);
    }

    // ── trust_slugs
    expect(markers.get("anon_select")).toBe("1");            // public read works
    expect(markers.get("anon_insert")).toBe("DENIED");        // anon has no INSERT grant
    expect(markers.get("b_insert_no_pro")).toBe("DENIED");    // pro role gate
    expect(markers.get("b_insert_pro")).toBe("ALLOWED");      // pro role passes
    expect(markers.get("b_forges_a")).toBe("DENIED");         // cannot own another user's slug
    expect(markers.get("b_update_a")).toBe("0");              // 0 rows updated (RLS silently filters)
    expect(markers.get("b_delete_a")).toBe("0");              // 0 rows deleted
    expect(markers.get("a_update_own")).toBe("1");            // owner can update
    expect(markers.get("a_delete_own")).toBe("1");            // owner can delete

    // ── scan_shares
    expect(markers.get("b_share_a_scan")).toBe("DENIED");     // scan-ownership cross-check
    expect(markers.get("a_share_own_scan")).toBe("ALLOWED");  // owner may share own scan
    expect(markers.get("anon_share_select")).toBe("0");       // anon cannot read shares
    expect(markers.get("b_share_select")).toBe("0");          // non-creator cannot read
  });
});