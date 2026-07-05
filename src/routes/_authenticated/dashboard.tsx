import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { toast } from "sonner";
import { notifyError } from "@/lib/errors";
import { RouteError } from "@/components/RouteError";
import { motion } from "framer-motion";
import { Skeleton } from "@/components/ui/skeleton";
import { ArrowRight, ChevronRight, ShieldCheck } from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { StatusDot } from "@/components/StatusDot";
import { SectionLabel } from "@/components/SectionLabel";
import { listMyScans, createScan } from "@/lib/scans.functions";

export const Route = createFileRoute("/_authenticated/dashboard")({
  head: () => ({ meta: [{ title: "Dashboard — VibeSafely" }] }),
  component: Dashboard,
  errorComponent: ({ error, reset }) => <RouteError error={error} reset={reset} title="We couldn't load your workspace" />,
  notFoundComponent: () => <div className="p-10 text-center">Not found</div>,
});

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
      toast.success("Scan started");
      setUrl("");
      qc.invalidateQueries({ queryKey: ["my-scans"] });
    },
    onError: (err) => notifyError(err, "Couldn't start scan."),
  });

  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      <main id="main-content" className="mx-auto max-w-6xl px-6 py-12">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <SectionLabel n="//">workspace</SectionLabel>
            <h1 className="mt-4 font-display text-5xl tracking-tight">Your scans.</h1>
          </div>
          <div className="font-mono text-[11px] uppercase tracking-[0.18em] text-muted-foreground">
            {scans.length} total · max 5 concurrent
          </div>
        </div>

        {/* Launcher */}
        <div className="mt-10 border border-border bg-card">
          <div className="flex items-center justify-between border-b border-border px-5 py-2.5">
            <span className="font-mono text-[11px] uppercase tracking-[0.2em] text-muted-foreground">
              new scan
            </span>
            <span className="font-mono text-[11px] text-muted-foreground">$ scan --url</span>
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!url.match(/^https?:\/\//i)) {
                toast.error("URL must start with http:// or https://");
                return;
              }
              create.mutate({ url, type });
            }}
            className="grid gap-3 p-5 sm:grid-cols-[1fr_180px_auto]"
          >
            <div>
              <Label htmlFor="url" className="sr-only">URL</Label>
              <Input id="url" placeholder="https://your-app.lovable.app" value={url} onChange={(e) => setUrl(e.target.value)} required maxLength={2048} className="font-mono" />
            </div>
            <Select value={type} onValueChange={(v) => setType(v as "starter" | "deep" | "continuous")}>
              <SelectTrigger className="font-mono"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="starter">starter · free</SelectItem>
                <SelectItem value="deep">deep · $15</SelectItem>
                <SelectItem value="continuous">continuous · $50/mo</SelectItem>
              </SelectContent>
            </Select>
            <Button type="submit" disabled={create.isPending} className="font-mono">
              run scan <ArrowRight className="h-4 w-4" />
            </Button>
          </form>
        </div>

        {/* Table */}
        <div className="mt-10">
          <SectionLabel>history</SectionLabel>
          {isLoading ? (
            <div className="mt-6 space-y-2">
              {[0, 1, 2].map((i) => (
                <Skeleton
                  key={i}
                  className="h-14 w-full animate-pulse rounded-none border border-border"
                  style={{ animationDelay: `${i * 120}ms` }}
                />
              ))}
            </div>
          ) : scans.length === 0 ? (
            <EmptyState onPick={(u) => setUrl(u)} />
          ) : (
            <motion.ul
              initial="hidden"
              animate="show"
              variants={{ hidden: {}, show: { transition: { staggerChildren: 0.04 } } }}
              className="mt-6 divide-y divide-border border border-border bg-card"
            >
              <li className="grid grid-cols-[1fr_120px_180px_140px_24px] gap-4 px-5 py-3 font-mono text-[10px] uppercase tracking-[0.18em] text-muted-foreground">
                <span>target</span>
                <span>type</span>
                <span>started</span>
                <span>status</span>
                <span />
              </li>
              {scans.map((s) => (
                <motion.li
                  key={s.id}
                  variants={{ hidden: { opacity: 0, y: 4 }, show: { opacity: 1, y: 0 } }}
                >
                  <Link
                    to="/scans/$id"
                    params={{ id: s.id }}
                    className="grid grid-cols-[1fr_120px_180px_140px_24px] items-center gap-4 px-5 py-4 transition-colors hover:bg-muted/40"
                  >
                    <span className="truncate font-mono text-sm">{s.url}</span>
                    <span className="font-mono text-[11px] uppercase tracking-[0.16em] text-muted-foreground">{s.type}</span>
                    <span className="font-mono text-xs text-muted-foreground">{new Date(s.created_at).toLocaleString()}</span>
                    <StatusDot status={s.status} />
                    <ChevronRight className="h-4 w-4 text-muted-foreground" />
                  </Link>
                </motion.li>
              ))}
            </motion.ul>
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
    <div className="mt-6 border border-dashed border-border bg-card/30 p-14 text-center">
      <span className="inline-grid h-10 w-10 place-items-center border border-primary/40 bg-primary/10 text-primary">
        <ShieldCheck className="h-5 w-5" />
      </span>
      <h2 className="mt-6 font-display text-3xl tracking-tight">No scans yet.</h2>
      <p className="mx-auto mt-3 max-w-md text-sm text-muted-foreground">
        Paste a live URL above. The Starter Scan runs 10 checks for exposed
        secrets, missing headers, and open databases — usually under 2 minutes.
      </p>
      <div className="mt-6 flex flex-wrap justify-center gap-2">
        {samples.map((s) => (
          <button
            key={s}
            onClick={() => onPick(s)}
            className="border border-border bg-background px-3 py-1.5 font-mono text-[11px] text-muted-foreground hover:border-primary hover:text-primary"
          >
            try → {s}
          </button>
        ))}
      </div>
    </div>
  );
}