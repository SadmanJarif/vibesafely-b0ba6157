import { RouteError } from "@/components/RouteError";
import { notifyError } from "@/lib/errors";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { listAppSettings, setAppSetting } from "@/lib/admin.functions";

export const Route = createFileRoute("/_authenticated/admin/settings")({
  component: AdminSettings,
  errorComponent: ({ error, reset }) => <RouteError error={error} reset={reset} />,
});

function AdminSettings() {
  const qc = useQueryClient();
  const listFn = useServerFn(listAppSettings);
  const setFn = useServerFn(setAppSetting);
  const { data: settings = [] } = useQuery({ queryKey: ["admin", "settings"], queryFn: () => listFn() });
  const [key, setKey] = useState("");
  const [value, setValue] = useState("");
  const save = useMutation({
    mutationFn: (v: { key: string; value: any }) => setFn({ data: v }),
    onSuccess: () => {
      toast.success("Saved");
      setKey(""); setValue("");
      qc.invalidateQueries({ queryKey: ["admin", "settings"] });
    },
    onError: (e) => notifyError(e),
  });

  return (
    <div className="space-y-8">
      <div className="rounded-xl border border-border/60 bg-card p-5">
        <h2 className="font-mono text-lg font-semibold">Add / update setting</h2>
        <p className="mt-1 text-xs text-muted-foreground">Non-secret config only. API keys live in Lovable Cloud Secrets.</p>
        <div className="mt-4 grid gap-3 sm:grid-cols-[200px_1fr_auto]">
          <div>
            <Label>Key</Label>
            <Input value={key} onChange={(e) => setKey(e.target.value)} placeholder="e.g. scan_max_pages" />
          </div>
          <div>
            <Label>Value (JSON)</Label>
            <Input value={value} onChange={(e) => setValue(e.target.value)} placeholder='"150" or {"on":true}' />
          </div>
          <div className="flex items-end">
            <Button
              onClick={() => {
                if (!key) return;
                let parsed: any = value;
                try { parsed = JSON.parse(value); } catch { /* keep as string */ }
                save.mutate({ key, value: parsed });
              }}
              disabled={save.isPending}
            >
              Save
            </Button>
          </div>
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-border/60 bg-card">
        <table className="w-full text-sm">
          <thead className="bg-secondary/40 text-left font-mono text-xs uppercase text-muted-foreground">
            <tr>
              <th className="px-4 py-3">Key</th>
              <th className="px-4 py-3">Value</th>
              <th className="px-4 py-3">Updated</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border/60">
            {settings.map((s: any) => (
              <tr key={s.key}>
                <td className="px-4 py-3 font-mono text-xs">{s.key}</td>
                <td className="px-4 py-3 font-mono text-xs"><pre>{JSON.stringify(s.value)}</pre></td>
                <td className="px-4 py-3 text-xs text-muted-foreground">{new Date(s.updated_at).toLocaleString()}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}