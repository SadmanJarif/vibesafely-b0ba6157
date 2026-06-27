import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { toast } from "sonner";
import { Plus, ExternalLink, ShieldCheck, Sparkles } from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { listMyScans, createScan } from "@/lib/scans.functions";

export const Route = createFileRoute("/_authenticated/dashboard")({
  head: () => ({ meta: [{ title: "Dashboard — VibeSafely" }] }),
  component: Dashboard,
  errorComponent: ({ error }) => <div className="p-10 text-center">Error: {String(error?.message ?? error)}</div>,
  notFoundComponent: () => <div className="p-10 text-center">Not found</div>,
});

const statusColor: Record<string, string> = {
  pending: "bg-muted text-muted-foreground",
  running: "bg-primary/20 text-primary",
  complete: "bg-accent/20 text-accent",
  error: "bg-destructive/20 text-destructive",
  cancelled: "bg-muted text-muted-foreground",
};

function Dashboard() {
  const qc = useQueryClient();
  const listFn = useServerFn(listMyScans);
  const createFn = useServerFn(createScan);
  const [url, setUrl] = useState("");
  const [type, setType] = useState<"starter" | "deep" | "continuous">("starter");

  const { data: scans = [], isLoading } = useQuery({
    queryKey: ["my-scans"],
    queryFn: () => listFn(),
  });

  const create = useMutation({
    mutationFn: (input: { url: string; type: "starter" | "deep" | "continuous" }) =>
      createFn({ data: input }),
    onSuccess: () => {
      toast.success("Scan queued");
      setUrl("");
      qc.invalidateQueries({ queryKey: ["my-scans"] });
    },
    onError: (err: Error) => toast.error(err.message),
  });

  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      <main className="mx-auto max-w-5xl px-6 py-12">
        <div className="flex items-end justify-between">
          <div>
            <h1 className="font-mono text-3xl font-semibold tracking-tight">Your scans</h1>
            <p className="mt-1 text-sm text-muted-foreground">Run a free Starter Scan in 2-3 minutes.</p>
          </div>
        </div>

        <div className="mt-8 rounded-2xl border border-border/60 bg-card p-6">
          <h2 className="font-mono text-lg font-semibold">New scan</h2>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!url.match(/^https?:\/\//i)) {
                toast.error("URL must start with http:// or https://");
                return;
              }
              create.mutate({ url, type });
            }}
            className="mt-4 grid gap-3 sm:grid-cols-[1fr_180px_auto]"
          >
            <div>
              <Label htmlFor="url" className="sr-only">URL</Label>
              <Input id="url" placeholder="https://your-app.lovable.app" value={url} onChange={(e) => setUrl(e.target.value)} required maxLength={2048} />
            </div>
            <Select value={type} onValueChange={(v) => setType(v as "starter" | "deep" | "continuous")}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="starter">Starter (Free)</SelectItem>
                <SelectItem value="deep">Deep ($15)</SelectItem>
                <SelectItem value="continuous">Continuous ($50/mo)</SelectItem>
              </SelectContent>
            </Select>
            <Button type="submit" disabled={create.isPending}>
              <Plus className="h-4 w-4" /> Scan
            </Button>
          </form>
        </div>

        <div className="mt-10">
          {isLoading ? (
            <p className="text-sm text-muted-foreground">Loading…</p>
          ) : scans.length === 0 ? (
            <EmptyState onPick={(u) => setUrl(u)} />
          ) : (
            <ul className="divide-y divide-border/60 rounded-2xl border border-border/60 bg-card">
              {scans.map((s) => (
                <li key={s.id} className="flex items-center justify-between gap-4 p-4">
                  <div className="min-w-0">
                    <Link to="/scans/$id" params={{ id: s.id }} className="block truncate font-mono text-sm text-foreground hover:text-primary">
                      {s.url}
                    </Link>
                    <div className="mt-1 flex items-center gap-2 text-xs text-muted-foreground">
                      <Badge variant="outline">{s.type}</Badge>
                      <span>{new Date(s.created_at).toLocaleString()}</span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className={`rounded-full px-2.5 py-1 font-mono text-xs ${statusColor[s.status] ?? ""}`}>
                      {s.status}
                    </span>
                    <Link to="/scans/$id" params={{ id: s.id }} className="text-muted-foreground hover:text-foreground">
                      <ExternalLink className="h-4 w-4" />
                    </Link>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </main>
    </div>
  );
}

function EmptyState({ onPick }: { onPick: (url: string) => void }) {
  const samples = [
    "https://your-app.lovable.app",
    "https://example.com",
  ];
  return (
    <div className="rounded-2xl border border-dashed border-border/60 bg-card/40 p-10 text-center">
      <span className="inline-flex h-12 w-12 items-center justify-center rounded-xl bg-primary/15 text-primary">
        <ShieldCheck className="h-6 w-6" />
      </span>
      <h2 className="mt-4 font-mono text-xl font-semibold">Run your first scan</h2>
      <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">
        Paste your live URL above. The Starter Scan runs 10 checks for exposed
        secrets, missing headers, and open databases — usually under 2 minutes.
      </p>
      <div className="mt-5 flex flex-wrap justify-center gap-2">
        {samples.map((s) => (
          <button
            key={s}
            onClick={() => onPick(s)}
            className="inline-flex items-center gap-1 rounded-md border border-border/60 bg-background px-3 py-1.5 font-mono text-xs text-muted-foreground hover:text-foreground"
          >
            <Sparkles className="h-3 w-3" /> {s}
          </button>
        ))}
      </div>
    </div>
  );
}