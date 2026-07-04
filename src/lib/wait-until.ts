// Cloudflare Workers terminate any Promise that outlives the fetch handler
// unless it's registered via ctx.waitUntil(). We stash the incoming
// ExecutionContext on globalThis in src/server.ts, then background jobs
// (scan runner, cron dispatch) route through this helper so they survive
// past the server function's HTTP response.
//
// In dev/Node/tests there is no ExecutionContext — we fall back to a plain
// fire-and-forget with error logging, which is fine because the Node
// process doesn't tear down promises between requests.

type CfCtx = { waitUntil?: (p: Promise<unknown>) => void };

export function setExecutionContext(ctx: unknown): void {
  (globalThis as { __cfCtx?: CfCtx }).__cfCtx =
    ctx && typeof (ctx as CfCtx).waitUntil === "function"
      ? (ctx as CfCtx)
      : undefined;
}

export function waitUntilBackground(promise: Promise<unknown>, label = "background-job"): void {
  const wrapped = promise.catch((err) => {
    console.error(`[${label}] failed:`, err);
  });
  const ctx = (globalThis as { __cfCtx?: CfCtx }).__cfCtx;
  if (ctx?.waitUntil) {
    try {
      ctx.waitUntil(wrapped);
      return;
    } catch (err) {
      console.error(`[${label}] ctx.waitUntil threw, falling back:`, err);
    }
  }
  // Dev/Node fallback — promise stays alive because the process persists.
  void wrapped;
}