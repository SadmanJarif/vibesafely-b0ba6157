#!/usr/bin/env node
// VibeSafely CLI — thin wrapper around the public /api/v1/scans API.
// Zero dependencies; requires Node >= 18 (uses global fetch).

import { readFileSync, writeFileSync, mkdirSync, existsSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { createInterface } from "node:readline/promises";
import { stdin as input, stdout as output } from "node:process";

const VERSION = "0.1.0";
const DEFAULT_API = "https://vibesafely.lovable.app";
const CONFIG_DIR = join(homedir(), ".vibesafely");
const CONFIG_PATH = join(CONFIG_DIR, "config.json");

// ---------- colour helpers (no deps) ----------
const tty = output.isTTY && !process.env.NO_COLOR;
const c = (code) => (s) => (tty ? `\x1b[${code}m${s}\x1b[0m` : String(s));
const dim = c("2");
const bold = c("1");
const red = c("31");
const yellow = c("33");
const green = c("32");
const cyan = c("36");
const magenta = c("35");
const gray = c("90");

const SEV_STYLE = {
  critical: (s) => bold(red(s)),
  high: red,
  medium: yellow,
  low: cyan,
  info: gray,
};

// ---------- arg parsing ----------
function parseArgs(argv) {
  const args = { _: [], flags: {} };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith("--")) {
      const eq = a.indexOf("=");
      if (eq !== -1) {
        args.flags[a.slice(2, eq)] = a.slice(eq + 1);
      } else {
        const key = a.slice(2);
        const next = argv[i + 1];
        if (next && !next.startsWith("-")) {
          args.flags[key] = next;
          i++;
        } else {
          args.flags[key] = true;
        }
      }
    } else if (a.startsWith("-")) {
      args.flags[a.slice(1)] = true;
    } else {
      args._.push(a);
    }
  }
  return args;
}

// ---------- config ----------
function loadConfig() {
  try {
    if (!existsSync(CONFIG_PATH)) return {};
    const raw = readFileSync(CONFIG_PATH, "utf8");
    return JSON.parse(raw);
  } catch {
    return {};
  }
}

function saveConfig(cfg) {
  mkdirSync(CONFIG_DIR, { recursive: true, mode: 0o700 });
  writeFileSync(CONFIG_PATH, JSON.stringify(cfg, null, 2), { mode: 0o600 });
  try {
    // tighten perms in case umask left it open
    // eslint-disable-next-line no-undef
    require("node:fs").chmodSync?.(CONFIG_PATH, 0o600);
  } catch {
    /* ignore */
  }
}

function getApiKey(flags) {
  return (
    flags["api-key"] ||
    process.env.VIBESAFELY_API_KEY ||
    loadConfig().apiKey ||
    null
  );
}

function getApiBase(flags) {
  const cfg = loadConfig();
  return String(flags["api"] || process.env.VIBESAFELY_API || cfg.api || DEFAULT_API).replace(/\/+$/, "");
}

// ---------- project url detection ----------
function detectProjectUrl(cwd) {
  // Best-effort: look at package.json "homepage" or common env files.
  try {
    const pkgPath = join(cwd, "package.json");
    if (existsSync(pkgPath)) {
      const pkg = JSON.parse(readFileSync(pkgPath, "utf8"));
      if (typeof pkg.homepage === "string" && /^https?:\/\//i.test(pkg.homepage)) {
        return pkg.homepage;
      }
    }
  } catch {
    /* ignore */
  }
  for (const name of [".env", ".env.local", ".env.production"]) {
    try {
      const p = join(cwd, name);
      if (!existsSync(p)) continue;
      const txt = readFileSync(p, "utf8");
      const m =
        /^(?:VITE_)?(?:SITE|PUBLIC|APP|NEXT_PUBLIC)_URL\s*=\s*["']?(https?:\/\/[^"'\s]+)/im.exec(txt) ||
        /^URL\s*=\s*["']?(https?:\/\/[^"'\s]+)/im.exec(txt);
      if (m) return m[1];
    } catch {
      /* ignore */
    }
  }
  return null;
}

// ---------- api client ----------
async function api(base, path, { method = "GET", token, body } = {}) {
  const res = await fetch(base + path, {
    method,
    headers: {
      accept: "application/json",
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...(body ? { "content-type": "application/json" } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    /* non-json */
  }
  return { status: res.status, ok: res.ok, body: json, raw: text };
}

// ---------- commands ----------
function printHelp() {
  const help = `${bold("vibesafely")} ${dim("v" + VERSION)} — outside-in security scanner for AI-built apps

${bold("USAGE")}
  npx vibesafely <command> [options]

${bold("COMMANDS")}
  check [url]         Run a scan against a URL (defaults to detected project URL)
  login               Save your API key to ${dim(CONFIG_PATH)}
  logout              Remove the saved API key
  whoami              Show which API key + endpoint are active
  help                Show this help

${bold("OPTIONS")}
  --type <t>          starter | deep   (default: starter)
  --min-severity <s>  info | low | medium | high | critical (default: info)
  --fail-on <s>       CI: exit 1 if any finding at or above this severity (default: high)
  --json              Machine-readable JSON output; suppresses TTY rendering
  --timeout <sec>     How long to wait for the scan to finish (default: 180)
  --api <url>         Override the API base URL (default: ${DEFAULT_API})
  --api-key <k>       Override the API key (else env VIBESAFELY_API_KEY or saved config)
  --no-wait           Return immediately after enqueueing the scan

${bold("EXAMPLES")}
  npx vibesafely login
  npx vibesafely check https://my-app.example.com
  npx vibesafely check --type deep --fail-on medium
  npx vibesafely check --json > scan.json

${bold("CI USAGE")}
  Set ${cyan("VIBESAFELY_API_KEY")} as a secret. The process exits non-zero when
  findings at or above --fail-on severity are present, so it fails the build.

${bold("DOCS")}
  Get an API key: ${cyan("https://vibesafely.lovable.app/api-keys")}
  Full API:       ${cyan("https://vibesafely.lovable.app/API.md")}
`;
  process.stdout.write(help + "\n");
}

async function cmdLogin(flags) {
  const base = getApiBase(flags);
  process.stdout.write(
    `Get an API key at ${cyan(base + "/api-keys")}\n`,
  );
  const rl = createInterface({ input, output });
  const token = (await rl.question("Paste your API key: ")).trim();
  rl.close();
  if (!/^vs_[a-z0-9]{8}\.[a-z0-9]{40}$/i.test(token)) {
    process.stderr.write(red("Invalid key format. Expected: vs_XXXXXXXX.XXXX…\n"));
    process.exit(1);
  }
  const cfg = loadConfig();
  cfg.apiKey = token;
  cfg.api = base;
  saveConfig(cfg);
  process.stdout.write(green(`Saved to ${CONFIG_PATH}\n`));
}

function cmdLogout() {
  const cfg = loadConfig();
  delete cfg.apiKey;
  saveConfig(cfg);
  process.stdout.write(green("Signed out.\n"));
}

function cmdWhoami(flags) {
  const key = getApiKey(flags);
  const base = getApiBase(flags);
  process.stdout.write(`endpoint: ${base}\n`);
  if (!key) {
    process.stdout.write(`api-key:  ${dim("(none — run `vibesafely login`)")}\n`);
    return;
  }
  const masked = key.replace(/(vs_[a-z0-9]{8}\.).+/i, "$1" + "•".repeat(8));
  process.stdout.write(`api-key:  ${masked}\n`);
}

async function cmdCheck(args) {
  const flags = args.flags;
  const asJson = !!flags.json;
  const log = (s) => {
    if (!asJson) process.stdout.write(s);
  };
  const err = (s) => process.stderr.write(s);

  const token = getApiKey(flags);
  if (!token) {
    err(red("No API key found. Run `npx vibesafely login` or set VIBESAFELY_API_KEY.\n"));
    process.exit(2);
  }
  const base = getApiBase(flags);

  let target = args._[1] || detectProjectUrl(process.cwd());
  if (!target) {
    err(red("No URL provided and none detected in ./package.json or ./.env.\n"));
    err(`Usage: ${bold("npx vibesafely check <url>")}\n`);
    process.exit(2);
  }
  if (!/^https?:\/\//i.test(target)) target = "https://" + target;

  const type = String(flags.type || "starter");
  if (!["starter", "deep", "continuous"].includes(type)) {
    err(red(`Invalid --type: ${type}\n`));
    process.exit(2);
  }
  const minSev = String(flags["min-severity"] || "info").toLowerCase();
  const failOn = String(flags["fail-on"] || "high").toLowerCase();
  const timeoutSec = Number(flags.timeout || 180);
  const noWait = !!flags["no-wait"];

  log(`${magenta("//")} vibesafely  ${dim("v" + VERSION)}\n`);
  log(`${gray("target")}   ${bold(target)}\n`);
  log(`${gray("type")}     ${type}\n`);
  log(`${gray("endpoint")} ${base}\n\n`);

  const start = await api(base, "/api/public/v1/scans", {
    method: "POST",
    token,
    body: { url: target, type, authorization_ack: true },
  });
  if (!start.ok) {
    const msg = start.body?.error || start.raw || `HTTP ${start.status}`;
    if (asJson) process.stdout.write(JSON.stringify({ error: msg, status: start.status }) + "\n");
    else err(red(`Failed to start scan: ${msg}\n`));
    process.exit(3);
  }
  const scanId = start.body.id;
  log(`${green("✓")} scan enqueued  ${dim(scanId)}\n`);

  if (noWait) {
    if (asJson) process.stdout.write(JSON.stringify(start.body, null, 2) + "\n");
    else log(`\nCheck later: ${cyan(base + "/scans/" + scanId)}\n`);
    return;
  }

  // Poll status
  const deadline = Date.now() + timeoutSec * 1000;
  let lastProgress = "";
  let statusRow = null;
  const spinner = ["⠋", "⠙", "⠹", "⠸", "⠼", "⠴", "⠦", "⠧", "⠇", "⠏"];
  let tick = 0;
  while (Date.now() < deadline) {
    await sleep(1500);
    const s = await api(base, `/api/public/v1/scans/${scanId}`, { token });
    if (!s.ok) {
      err(red(`\nStatus check failed: ${s.body?.error || s.status}\n`));
      process.exit(3);
    }
    statusRow = s.body;
    const prog = statusRow.progress || statusRow.status;
    if (!asJson) {
      const sp = tty ? spinner[tick++ % spinner.length] : "·";
      const line = `\r${cyan(sp)} ${prog}${" ".repeat(Math.max(0, lastProgress.length - String(prog).length))}`;
      process.stdout.write(line);
      lastProgress = String(prog);
    }
    if (statusRow.status === "success" || statusRow.status === "error") break;
  }
  if (!asJson) process.stdout.write("\n");

  if (!statusRow || (statusRow.status !== "success" && statusRow.status !== "error")) {
    err(yellow(`Scan didn't finish within ${timeoutSec}s — check ${base}/scans/${scanId}\n`));
    process.exit(4);
  }
  if (statusRow.status === "error") {
    if (asJson) process.stdout.write(JSON.stringify(statusRow, null, 2) + "\n");
    else err(red(`Scan failed: ${statusRow.error || "unknown error"}\n`));
    process.exit(3);
  }

  const findings = await api(
    base,
    `/api/public/v1/scans/${scanId}/findings?min_severity=${encodeURIComponent(minSev)}`,
    { token },
  );
  if (!findings.ok) {
    err(red(`Failed to fetch findings: ${findings.body?.error || findings.status}\n`));
    process.exit(3);
  }

  if (asJson) {
    process.stdout.write(
      JSON.stringify(
        {
          id: scanId,
          url: statusRow.url,
          status: statusRow.status,
          grade: statusRow.grade,
          score: statusRow.score,
          severity_counts: statusRow.severity_counts,
          findings: findings.body.findings,
          report_url: `${base}/scans/${scanId}`,
        },
        null,
        2,
      ) + "\n",
    );
  } else {
    renderReport(statusRow, findings.body.findings, base);
  }

  // Exit code for CI
  const rank = { critical: 0, high: 1, medium: 2, low: 3, info: 4 };
  const failRank = rank[failOn] ?? 1;
  const worst = (findings.body.findings || []).reduce((acc, f) => {
    const r = rank[String(f.severity || "info").toLowerCase()] ?? 4;
    return Math.min(acc, r);
  }, 5);
  if (worst <= failRank) {
    if (!asJson) err(red(`\nFailing: found ≥ ${failOn}-severity issue(s).\n`));
    process.exit(1);
  }
}

function renderReport(status, findings, base) {
  const bar = "─".repeat(56);
  process.stdout.write("\n" + gray(bar) + "\n");
  process.stdout.write(
    `${bold("Report")}   ${status.url}\n` +
      `${gray("grade")}    ${bold(status.grade || "—")}   ${gray("score")} ${status.score ?? "—"}\n`,
  );
  const counts = status.severity_counts || {};
  const parts = ["critical", "high", "medium", "low", "info"]
    .map((k) => (counts[k] ? `${SEV_STYLE[k](k)}:${counts[k]}` : null))
    .filter(Boolean);
  process.stdout.write(`${gray("summary")}  ${parts.join("  ") || dim("no findings")}\n`);
  process.stdout.write(gray(bar) + "\n\n");

  if (!findings || findings.length === 0) {
    process.stdout.write(green("Clean scan — no findings at or above the minimum severity.\n"));
  } else {
    for (const f of findings) {
      const sev = String(f.severity || "info").toLowerCase();
      const badge = (SEV_STYLE[sev] || gray)(`[${sev.toUpperCase()}]`);
      process.stdout.write(`${badge} ${bold(f.title || "Untitled finding")}\n`);
      if (f.target) process.stdout.write(`  ${gray("target ")}${f.target}\n`);
      if (f.cwe) process.stdout.write(`  ${gray("cwe    ")}${f.cwe}\n`);
      if (f.description) process.stdout.write(`  ${gray("info   ")}${wrap(f.description, 4)}\n`);
      if (f.evidence) process.stdout.write(`  ${gray("proof  ")}${dim(wrap(f.evidence, 4))}\n`);
      if (f.fix) process.stdout.write(`  ${gray("fix    ")}${wrap(f.fix, 4)}\n`);
      process.stdout.write("\n");
    }
  }
  process.stdout.write(`Full report: ${cyan(base + "/scans/" + status.id)}\n`);
}

function wrap(text, indent) {
  const width = Math.max(40, (output.columns || 80) - indent - 8);
  const words = String(text).split(/\s+/);
  const lines = [];
  let cur = "";
  for (const w of words) {
    if ((cur + " " + w).trim().length > width) {
      lines.push(cur);
      cur = w;
    } else {
      cur = (cur + " " + w).trim();
    }
  }
  if (cur) lines.push(cur);
  return lines.join("\n" + " ".repeat(indent) + "       ");
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

// ---------- main ----------
const args = parseArgs(process.argv.slice(2));
const cmd = args._[0];

try {
  switch (cmd) {
    case undefined:
    case "help":
    case "-h":
    case "--help":
      printHelp();
      break;
    case "version":
    case "-v":
    case "--version":
      process.stdout.write(VERSION + "\n");
      break;
    case "login":
      await cmdLogin(args.flags);
      break;
    case "logout":
      cmdLogout();
      break;
    case "whoami":
      cmdWhoami(args.flags);
      break;
    case "check":
    case "scan":
      await cmdCheck(args);
      break;
    default:
      process.stderr.write(red(`Unknown command: ${cmd}\n`));
      printHelp();
      process.exit(2);
  }
} catch (e) {
  process.stderr.write(red(`Error: ${e?.message || e}\n`));
  process.exit(1);
}