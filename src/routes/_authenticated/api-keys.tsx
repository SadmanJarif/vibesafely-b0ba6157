import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { Copy, KeyRound, Trash2 } from "lucide-react";
import { createApiKey, listApiKeys, revokeApiKey } from "@/lib/api-keys.functions";

export const Route = createFileRoute("/_authenticated/api-keys")({
  head: () => ({ meta: [{ title: "API keys — VibeSafely" }] }),
  component: ApiKeysPage,
  errorComponent: ({ error }) => (
    <div className="p-8 text-sm text-destructive" role="alert">
      Failed to load API keys: {error.message}
    </div>
  ),
});

function ApiKeysPage() {
  const list = useServerFn(listApiKeys);
  const create = useServerFn(createApiKey);
  const revoke = useServerFn(revokeApiKey);
  const qc = useQueryClient();

  const { data: keys, isLoading } = useQuery({
    queryKey: ["api-keys"],
    queryFn: () => list(),
  });

  const [name, setName] = useState("");
  const [freshToken, setFreshToken] = useState<string | null>(null);

  const createMut = useMutation({
    mutationFn: (n: string) => create({ data: { name: n } }),
    onSuccess: (res) => {
      setFreshToken(res.token);
      setName("");
      qc.invalidateQueries({ queryKey: ["api-keys"] });
      toast.success("API key created — copy it now, it won't be shown again.");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const revokeMut = useMutation({
    mutationFn: (id: string) => revoke({ data: { id } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["api-keys"] });
      toast.success("Key revoked.");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  async function copyToken() {
    if (!freshToken) return;
    try {
      await navigator.clipboard.writeText(freshToken);
      toast.success("Copied to clipboard.");
    } catch {
      toast.error("Copy failed — select and copy manually.");
    }
  }

  return (
    <main id="main-content" className="mx-auto max-w-4xl px-6 py-12">
      <div className="font-mono text-[11px] uppercase tracking-[0.22em] text-muted-foreground">// integrations</div>
      <h1 className="mt-3 font-display text-5xl tracking-tight">API keys.</h1>
      <p className="mt-3 max-w-2xl text-sm text-muted-foreground">
        Create tokens to trigger scans from CI or fetch results from scripts.
        Tokens are shown once at creation — treat them like passwords.
      </p>

      {freshToken ? (
        <div className="mt-8 rounded-sm border border-emerald-500/40 bg-emerald-500/5 p-4">
          <div className="mb-2 font-mono text-[11px] uppercase tracking-[0.18em] text-emerald-300">
            Copy your token now
          </div>
          <div className="flex items-stretch gap-2">
            <code className="flex-1 select-all break-all rounded-sm border border-emerald-500/30 bg-background/60 p-3 font-mono text-xs text-emerald-100">
              {freshToken}
            </code>
            <button
              type="button"
              onClick={copyToken}
              className="inline-flex items-center gap-1 rounded-sm border border-emerald-500/40 bg-emerald-500/10 px-3 font-mono text-[11px] uppercase tracking-[0.14em] text-emerald-200 hover:bg-emerald-500/15"
            >
              <Copy className="h-3.5 w-3.5" aria-hidden /> copy
            </button>
          </div>
          <button
            type="button"
            onClick={() => setFreshToken(null)}
            className="mt-3 font-mono text-[11px] uppercase tracking-[0.14em] text-muted-foreground hover:text-foreground"
          >
            I've saved it — dismiss
          </button>
        </div>
      ) : null}

      <section className="mt-10 rounded-sm border border-border bg-card">
        <div className="border-b border-border px-5 py-2.5 font-mono text-[11px] uppercase tracking-[0.2em] text-muted-foreground">
          create key
        </div>
        <form
          className="flex flex-col gap-3 p-6 sm:flex-row sm:items-end"
          onSubmit={(e) => {
            e.preventDefault();
            if (!name.trim()) return;
            createMut.mutate(name.trim());
          }}
        >
          <label className="flex-1">
            <span className="mb-1 block font-mono text-[11px] uppercase tracking-[0.18em] text-muted-foreground">
              name
            </span>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={80}
              placeholder="e.g. github-actions"
              className="w-full rounded-sm border border-border bg-background px-3 py-2 font-mono text-sm outline-none focus:border-primary"
            />
          </label>
          <button
            type="submit"
            disabled={createMut.isPending || !name.trim()}
            className="inline-flex items-center gap-2 rounded-sm border border-primary bg-primary px-4 py-2 font-mono text-[11px] uppercase tracking-[0.16em] text-primary-foreground disabled:opacity-50"
          >
            <KeyRound className="h-3.5 w-3.5" aria-hidden />
            {createMut.isPending ? "creating…" : "create key →"}
          </button>
        </form>
      </section>

      <section className="mt-10 rounded-sm border border-border bg-card">
        <div className="border-b border-border px-5 py-2.5 font-mono text-[11px] uppercase tracking-[0.2em] text-muted-foreground">
          your keys
        </div>
        <div className="overflow-hidden">
          <table className="w-full text-sm">
            <thead className="text-left font-mono text-[10px] uppercase tracking-[0.14em] text-muted-foreground">
              <tr>
                <th className="px-5 py-3">Name</th>
                <th className="px-3 py-3">Prefix</th>
                <th className="px-3 py-3">Created</th>
                <th className="px-3 py-3">Last used</th>
                <th className="px-3 py-3">Status</th>
                <th className="px-5 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {isLoading ? (
                <tr><td colSpan={6} className="px-5 py-6 text-center text-muted-foreground">Loading…</td></tr>
              ) : (keys ?? []).length === 0 ? (
                <tr><td colSpan={6} className="px-5 py-6 text-center text-muted-foreground">No keys yet.</td></tr>
              ) : (
                (keys ?? []).map((k) => (
                  <tr key={k.id} className="hover:bg-muted/10">
                    <td className="px-5 py-3 font-mono text-xs">{k.name}</td>
                    <td className="px-3 py-3 font-mono text-xs text-muted-foreground">vs_{k.prefix}.…</td>
                    <td className="px-3 py-3 font-mono text-[11px] text-muted-foreground">{new Date(k.created_at).toLocaleDateString()}</td>
                    <td className="px-3 py-3 font-mono text-[11px] text-muted-foreground">
                      {k.last_used_at ? new Date(k.last_used_at).toLocaleString() : "—"}
                    </td>
                    <td className="px-3 py-3 font-mono text-[11px]">
                      {k.revoked_at ? (
                        <span className="rounded-sm border border-red-500/40 bg-red-500/10 px-1.5 py-0.5 text-red-300">revoked</span>
                      ) : (
                        <span className="rounded-sm border border-emerald-500/40 bg-emerald-500/10 px-1.5 py-0.5 text-emerald-300">active</span>
                      )}
                    </td>
                    <td className="px-5 py-3 text-right">
                      {!k.revoked_at ? (
                        <button
                          type="button"
                          onClick={() => {
                            if (confirm(`Revoke "${k.name}"? Any CI job using it will start failing immediately.`)) {
                              revokeMut.mutate(k.id);
                            }
                          }}
                          className="inline-flex items-center gap-1 rounded-sm border border-border px-2 py-1 font-mono text-[10px] uppercase tracking-[0.14em] text-muted-foreground hover:border-red-500/40 hover:text-red-300"
                        >
                          <Trash2 className="h-3 w-3" aria-hidden />
                          revoke
                        </button>
                      ) : null}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </main>
  );
}