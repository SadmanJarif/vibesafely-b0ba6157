# vibesafely

> Outside-in security scanner for AI-built apps (Lovable, Bolt, Cursor, v0).
> Run a scan from your terminal or CI, get findings with copy-paste fix prompts.

```bash
npx vibesafely login
npx vibesafely check https://my-app.example.com
```

## Install

No install needed — use `npx vibesafely …`. Or install globally:

```bash
npm i -g vibesafely
```

Requires Node 18+.

## Auth

Create an API key at https://vibesafely.lovable.app/api-keys, then:

```bash
npx vibesafely login             # interactive; saved to ~/.vibesafely/config.json (chmod 600)
# or
export VIBESAFELY_API_KEY=vs_xxxxxxxx.xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
```

## Commands

| Command | What it does |
| --- | --- |
| `vibesafely check [url]` | Start a scan, poll, render findings. Infers URL from `./package.json#homepage` or `./.env` when omitted. |
| `vibesafely login` | Save an API key to `~/.vibesafely/config.json`. |
| `vibesafely logout` | Remove the saved key. |
| `vibesafely whoami` | Show the active endpoint and masked key. |

## Options

```
--type <t>          starter | deep         (default: starter)
--min-severity <s>  info|low|medium|high|critical (default: info)
--fail-on <s>       CI: exit 1 at or above this severity (default: high)
--json              Machine-readable JSON output
--timeout <sec>     Max wait for the scan to finish (default: 180)
--api <url>         Override API base URL
--api-key <k>       Override the API key for this run
--no-wait           Enqueue the scan and return immediately
```

## CI usage

Add `VIBESAFELY_API_KEY` as a repo secret. Example GitHub Actions step:

```yaml
- name: VibeSafely scan
  env:
    VIBESAFELY_API_KEY: ${{ secrets.VIBESAFELY_API_KEY }}
  run: npx -y vibesafely check https://staging.my-app.com --fail-on high
```

The process exits non-zero when a finding at or above `--fail-on` severity
is present, so the build fails. `--json` prints a parseable report to stdout
for downstream tooling.

## Exit codes

| Code | Meaning |
| --- | --- |
| `0` | Scan finished; nothing at or above `--fail-on`. |
| `1` | Finding at or above `--fail-on`. |
| `2` | Bad invocation (missing key/URL, bad flag). |
| `3` | API or scanner error. |
| `4` | Timed out waiting for the scan. |

## Docs

- API reference: https://vibesafely.lovable.app/API.md
- Product:       https://vibesafely.lovable.app