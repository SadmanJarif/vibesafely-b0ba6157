import { RouteError } from "@/components/RouteError";
import { notifyError } from "@/lib/errors";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { useAuth } from "@/hooks/useAuth";
import { getNotificationSettings, saveNotificationSettings } from "@/lib/notifications.functions";
import { Link } from "@tanstack/react-router";

export const Route = createFileRoute("/_authenticated/settings")({
  head: () => ({ meta: [{ title: "Settings — VibeSafely" }] }),
  component: SettingsPage,
  errorComponent: ({ error, reset }) => <RouteError error={error} reset={reset} />,
});

function SettingsPage() {
  const { user, roles } = useAuth();
  return (
    <div className="min-h-screen bg-background">
      <main id="main-content" className="mx-auto max-w-3xl px-6 py-12">
        <div className="font-mono text-[11px] uppercase tracking-[0.22em] text-muted-foreground">// settings</div>
        <h1 className="mt-3 font-display text-5xl tracking-tight">Account.</h1>
        <div className="mt-10 border border-border bg-card">
          <div className="border-b border-border px-5 py-2.5 font-mono text-[11px] uppercase tracking-[0.2em] text-muted-foreground">
            identity
          </div>
          <dl className="grid grid-cols-1 gap-y-4 p-4 text-sm sm:grid-cols-[140px_minmax(0,1fr)] sm:p-6">
            <dt className="font-mono text-[11px] uppercase tracking-[0.18em] text-muted-foreground">email</dt>
            <dd className="min-w-0 break-all font-mono">{user?.email}</dd>
            <dt className="font-mono text-[11px] uppercase tracking-[0.18em] text-muted-foreground">user id</dt>
            <dd className="min-w-0 break-all font-mono text-xs text-muted-foreground">{user?.id}</dd>
            <dt className="font-mono text-[11px] uppercase tracking-[0.18em] text-muted-foreground">roles</dt>
            <dd className="flex min-w-0 flex-wrap gap-1.5">
              {(roles.length ? roles : ["user"]).map((r) => (
                <span key={r} className="border border-border bg-background px-2 py-0.5 font-mono text-[11px]">{r}</span>
              ))}
            </dd>
          </dl>
        </div>
        <NotificationSettingsCard />
        <div className="mt-8 rounded-sm border border-border bg-card p-6">
          <div className="font-mono text-[11px] uppercase tracking-[0.18em] text-muted-foreground">
            integrations
          </div>
          <h2 className="mt-2 text-lg font-semibold text-foreground">API keys</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Create machine tokens to trigger scans from CI and fetch results
            over HTTP.
          </p>
          <Link
            to="/api-keys"
            className="mt-3 inline-flex items-center gap-2 rounded-sm border border-border px-3 py-2 font-mono text-[11px] uppercase tracking-[0.14em] text-muted-foreground hover:border-primary hover:text-foreground"
          >
            manage API keys →
          </Link>
        </div>
        <div className="mt-8 rounded-sm border border-border bg-card p-6">
          <div className="font-mono text-[11px] uppercase tracking-[0.18em] text-muted-foreground">
            scanner
          </div>
          <h2 className="mt-2 text-lg font-semibold text-foreground">Scanner presets</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Save reusable scanner configurations (depth, sensitivity, engines) and
            pick which one runs each scan.
          </p>
          <Link
            to="/settings/scanner-presets"
            className="mt-3 inline-flex items-center gap-2 rounded-sm border border-border px-3 py-2 font-mono text-[11px] uppercase tracking-[0.14em] text-muted-foreground hover:border-primary hover:text-foreground"
          >
            manage presets →
          </Link>
        </div>
      </main>
    </div>
  );
}

const SEV_OPTIONS = ["critical", "high", "medium", "low"] as const;

function NotificationSettingsCard() {
  const qc = useQueryClient();
  const getFn = useServerFn(getNotificationSettings);
  const saveFn = useServerFn(saveNotificationSettings);
  const { data } = useQuery({ queryKey: ["notif-settings"], queryFn: () => getFn() });

  const [inApp, setInApp] = useState(true);
  const [webhookEnabled, setWebhookEnabled] = useState(false);
  const [webhookUrl, setWebhookUrl] = useState("");
  const [sev, setSev] = useState<string[]>(["critical", "high"]);

  useEffect(() => {
    if (!data) return;
    setInApp(data.in_app_enabled);
    setWebhookEnabled(data.webhook_enabled);
    setWebhookUrl(data.webhook_url ?? "");
    setSev(data.alert_severities ?? ["critical", "high"]);
  }, [data]);

  const save = useMutation({
    mutationFn: () =>
      saveFn({
        data: {
          in_app_enabled: inApp,
          webhook_enabled: webhookEnabled,
          webhook_url: webhookUrl || null,
          alert_severities: sev as ("critical" | "high" | "medium" | "low")[],
        },
      }),
    onSuccess: () => {
      toast.success("Saved");
      qc.invalidateQueries({ queryKey: ["notif-settings"] });
    },
    onError: (e) => notifyError(e),
  });

  function toggleSev(s: string) {
    setSev((prev) => (prev.includes(s) ? prev.filter((x) => x !== s) : [...prev, s]));
  }

  return (
    <div className="mt-8 border border-border bg-card">
      <div className="border-b border-border px-5 py-2.5 font-mono text-[11px] uppercase tracking-[0.2em] text-muted-foreground">
        alerts
      </div>
      <div className="space-y-6 p-6">
        <p className="text-sm text-muted-foreground">
          Alerts fire when a continuous scan finds a <em>new</em> issue matching your severities. One-off scans don't trigger alerts.
        </p>

        <div className="flex items-center justify-between">
          <div>
            <Label className="font-mono text-[12px]">in-app inbox</Label>
            <p className="text-xs text-muted-foreground">Show new findings in the bell icon.</p>
          </div>
          <Switch checked={inApp} onCheckedChange={setInApp} />
        </div>

        <div className="flex items-center justify-between">
          <div>
            <Label className="font-mono text-[12px]">webhook (Slack-compatible)</Label>
            <p className="text-xs text-muted-foreground">POSTs <code className="font-mono">{`{ text }`}</code> JSON to your URL.</p>
          </div>
          <Switch checked={webhookEnabled} onCheckedChange={setWebhookEnabled} />
        </div>

        {webhookEnabled && (
          <div>
            <Label htmlFor="webhook" className="font-mono text-[11px] uppercase tracking-[0.18em] text-muted-foreground">webhook url</Label>
            <Input
              id="webhook"
              type="url"
              placeholder="https://hooks.slack.com/services/…"
              value={webhookUrl}
              onChange={(e) => setWebhookUrl(e.target.value)}
              className="mt-1.5 font-mono"
            />
          </div>
        )}

        <div>
          <Label className="font-mono text-[11px] uppercase tracking-[0.18em] text-muted-foreground">alert on</Label>
          <div className="mt-2 flex flex-wrap gap-2">
            {SEV_OPTIONS.map((s) => {
              const on = sev.includes(s);
              return (
                <button
                  key={s}
                  type="button"
                  onClick={() => toggleSev(s)}
                  className={`border px-3 py-1 font-mono text-[11px] uppercase tracking-[0.18em] ${on ? "border-primary bg-primary/10 text-primary" : "border-border text-muted-foreground hover:text-foreground"}`}
                >
                  {s}
                </button>
              );
            })}
          </div>
        </div>

        <Button onClick={() => save.mutate()} disabled={save.isPending} className="font-mono">
          {save.isPending ? "saving…" : "save settings →"}
        </Button>
      </div>
    </div>
  );
}