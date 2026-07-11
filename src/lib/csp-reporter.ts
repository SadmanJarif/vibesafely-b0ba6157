// Client-side reporter: forwards SecurityPolicyViolation events (and any
// same-page JS errors) to /api/public/csp-report. Rate-limited to avoid
// hammering the endpoint on runaway policies.

const SEEN = new Set<string>();
let sent = 0;
const MAX_PER_SESSION = 25;

function key(ev: SecurityPolicyViolationEvent) {
  return [
    ev.violatedDirective,
    ev.blockedURI || "inline",
    ev.sourceFile,
    ev.lineNumber,
  ].join("|");
}

function post(body: unknown) {
  const url = "/api/public/csp-report";
  const payload = JSON.stringify(body);
  try {
    if (typeof navigator !== "undefined" && navigator.sendBeacon) {
      const blob = new Blob([payload], { type: "application/json" });
      if (navigator.sendBeacon(url, blob)) return;
    }
    void fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: payload,
      keepalive: true,
    }).catch(() => {});
  } catch {
    /* never throw from reporter */
  }
}

export function installCspReporter() {
  if (typeof window === "undefined") return;
  const anyWin = window as unknown as { __vsCspReporterInstalled?: boolean };
  if (anyWin.__vsCspReporterInstalled) return;
  anyWin.__vsCspReporterInstalled = true;

  window.addEventListener("securitypolicyviolation", (ev) => {
    if (sent >= MAX_PER_SESSION) return;
    const k = key(ev);
    if (SEEN.has(k)) return;
    SEEN.add(k);
    sent += 1;
    post({
      documentURI: ev.documentURI,
      referrer: ev.referrer,
      violatedDirective: ev.violatedDirective,
      effectiveDirective: ev.effectiveDirective,
      blockedURI: ev.blockedURI,
      sourceFile: ev.sourceFile,
      lineNumber: ev.lineNumber,
      columnNumber: ev.columnNumber,
      sample: ev.sample?.slice(0, 512),
      disposition: ev.disposition,
      statusCode: ev.statusCode,
    });
  });
}