import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { Radar, Play, Trash2, Pause, PlayCircle } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { RouteError } from "@/components/RouteError";
import {
  listSchedules,
  createSchedule,
  updateSchedule,
  deleteSchedule,
  runScheduleNow,
} from "@/lib/schedules.functions";

export const Route = createFileRoute("/_authenticated/monitoring")({
  head: () => ({
    meta: [
      { title: "Recurring scans & risk alerts — VibeSafely" },
      {
        name: "description",
        content:
          "Schedule recurring security scans per domain and get notified the moment a domain's risk status changes.",
      },
      { property: "og:title", content: "Recurring scans & risk alerts — VibeSafely" },
      {
        property: "og:description",
        content: "Monitor your domains on a daily, weekly or monthly cadence.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: MonitoringPage,
  errorComponent: ({ error, reset }) => <RouteError error={error} reset={reset} />,
});

const RISK_CLASS: Record<string, string> = {
  critical: "text-destructive",
  high: "text-destructive",
  medium: "text-yellow-500",
  low: "text-muted-foreground",
  clear: "text-primary",
};

function MonitoringPage() {
  const qc = useQueryClient();
  const list = useServerFn(listSchedules);
  const create = useServerFn(createSchedule);
  const update = useServerFn(updateSchedule);
  const remove = useServerFn(deleteSchedule);
  const runNow = useServerFn(runScheduleNow);

  const [url, setUrl] = useState("");
  const [freq, setFreq] = useState<"daily" | "weekly" | "monthly">("weekly");
  const [depth, setDepth] = useState<"starter" | "deep">("starter");
  const [ack, setAck] = useState(false);

  const { data: schedules = [], isLoading } = useQuery({
    queryKey: ["scan-schedules"],
    queryFn: () => list(),
  });

  const invalidate = () => qc.invalidateQueries({ queryKey: ["scan-schedules"] });

  const addMut = useMutation({
    mutationFn: () =>
      create({ data: { url, frequency: freq, scan_type: depth, authorization_ack: true } }),
    onSuccess: () => {
      setUrl("");
      setAck(false);
      invalidate();
      toast.success("Monitoring started — first scan runs shortly.");
    },
    onError: (e: any) => toast.error(e?.message ?? "Could not create schedule."),
  });

  const patchMut = useMutation({
    mutationFn: (vars: { id: string; enabled?: boolean; frequency?: any }) =>
      update({ data: vars }),
    onSuccess: invalidate,
    onError: (e: any) => toast.error(e?.message ?? "Update failed."),
  });

  const delMut = useMutation({
    mutationFn: (id: string) => remove({ data: { id } }),
    onSuccess: () => {
      invalidate();
      toast.success("Schedule removed.");
    },
  });

  const runMut = useMutation({
    mutationFn: (id: string) => runNow({ data: { id } }),
    onSuccess: () => {
      invalidate();
      toast.success("Queued — the next monitoring tick will run this scan.");
    },
  });

  return (
    <div className="min-h-screen bg-background">
      <main id="main-content" className="mx-auto max-w-4xl px-6 py-12">
        <div className="font-mono text-[11px] uppercase tracking-[0.22em] text-muted-foreground">
          // monitoring
        </div>
        <h1 className="mt-3 font-display text-5xl tracking-tight">Recurring scans.</h1>
        <p className="mt-3 max-w-xl font-mono text-sm text-muted-foreground">
          Watch a domain on a schedule. When its risk status changes, you get an alert in your{" "}
          <Link to="/notifications" className="text-primary underline underline-offset-4">
            inbox
          </Link>{" "}
          (and your webhook, if configured in{" "}
          <Link to="/settings" className="text-primary underline underline-offset-4">
            settings
          </Link>
          ).
        </p>

        <form
          className="mt-10 space-y-4 border border-border p-6"
          onSubmit={(e) => {
            e.preventDefault();
            if (!ack) {
              toast.error("Confirm you are authorized to scan this domain.");
              return;
            }
            addMut.mutate();
          }}
        >
          <div className="grid gap-4 sm:grid-cols-[1fr_auto_auto]">
            <div>
              <Label htmlFor="sched-url" className="font-mono text-xs uppercase tracking-widest">
                Domain
              </Label>
              <Input
                id="sched-url"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="myapp.com"
                className="mt-2 font-mono"
                required
              />
            </div>
            <div>
              <Label className="font-mono text-xs uppercase tracking-widest">Every</Label>
              <Select value={freq} onValueChange={(v) => setFreq(v as typeof freq)}>
                <SelectTrigger className="mt-2 w-36 font-mono">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="daily">day</SelectItem>
                  <SelectItem value="weekly">week</SelectItem>
                  <SelectItem value="monthly">month</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="font-mono text-xs uppercase tracking-widest">Depth</Label>
              <Select value={depth} onValueChange={(v) => setDepth(v as typeof depth)}>
                <SelectTrigger className="mt-2 w-32 font-mono">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="starter">starter</SelectItem>
                  <SelectItem value="deep">deep</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <label className="flex items-start gap-3 font-mono text-xs text-muted-foreground">
            <Checkbox checked={ack} onCheckedChange={(v) => setAck(Boolean(v))} />
            <span>I own this domain or am authorized to scan it repeatedly.</span>
          </label>
          <Button type="submit" disabled={addMut.isPending} className="font-mono">
            <Radar className="h-4 w-4" /> start monitoring
          </Button>
        </form>

        <div className="mt-10 space-y-3">
          {isLoading ? (
            <p className="font-mono text-sm text-muted-foreground">loading schedules…</p>
          ) : schedules.length === 0 ? (
            <div className="border border-dashed border-border p-10 text-center">
              <Radar className="mx-auto h-6 w-6 text-muted-foreground" />
              <p className="mt-3 font-mono text-sm text-muted-foreground">
                no domains monitored yet.
              </p>
            </div>
          ) : (
            schedules.map((s: any) => (
              <div
                key={s.id}
                className="flex flex-col gap-4 border border-border p-5 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <div className="truncate font-mono text-sm">{s.host}</div>
                  <div className="mt-1 font-mono text-[11px] uppercase tracking-[0.18em] text-muted-foreground">
                    {s.scan_type} · every {s.frequency.replace("ly", "")} ·{" "}
                    {s.enabled ? "active" : "paused"}
                  </div>
                  <div className="mt-2 font-mono text-xs">
                    risk{" "}
                    <span className={RISK_CLASS[s.last_risk_level ?? "low"] ?? ""}>
                      {s.last_risk_level ?? "pending first scan"}
                    </span>
                    {s.last_score !== null && s.last_score !== undefined ? (
                      <span className="text-muted-foreground">
                        {" "}
                        · score {s.last_score} · {s.last_critical} critical / {s.last_high} high
                      </span>
                    ) : null}
                  </div>
                  <div className="mt-1 font-mono text-[11px] text-muted-foreground">
                    next run {new Date(s.next_run_at).toLocaleString()}
                    {s.last_scan_id ? (
                      <>
                        {" · "}
                        <Link
                          to="/scans/$id"
                          params={{ id: s.last_scan_id }}
                          className="text-primary underline underline-offset-4"
                        >
                          last report
                        </Link>
                      </>
                    ) : null}
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    className="font-mono"
                    onClick={() => runMut.mutate(s.id)}
                  >
                    <Play className="h-3.5 w-3.5" /> run now
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    className="font-mono"
                    onClick={() => patchMut.mutate({ id: s.id, enabled: !s.enabled })}
                  >
                    {s.enabled ? (
                      <>
                        <Pause className="h-3.5 w-3.5" /> pause
                      </>
                    ) : (
                      <>
                        <PlayCircle className="h-3.5 w-3.5" /> resume
                      </>
                    )}
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="font-mono text-destructive"
                    onClick={() => delMut.mutate(s.id)}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            ))
          )}
        </div>
      </main>
    </div>
  );
}
