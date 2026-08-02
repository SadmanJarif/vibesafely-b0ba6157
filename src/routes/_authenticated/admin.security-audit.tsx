import { RouteError } from "@/components/RouteError";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogFooter,
} from "@/components/ui/dialog";
import { listSecurityAudit, recordSecurityFix } from "@/lib/security-audit.functions";
import { notifyError } from "@/lib/errors";

export const Route = createFileRoute("/_authenticated/admin/security-audit")({
  component: SecurityAuditPage,
  errorComponent: ({ error, reset }) => <RouteError error={error} reset={reset} />,
});

function SecurityAuditPage() {
  const qc = useQueryClient();
  const listFn = useServerFn(listSecurityAudit);
  const recordFn = useServerFn(recordSecurityFix);
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);

  const { data = [], isLoading } = useQuery({
    queryKey: ["admin", "security-audit"],
    queryFn: () => listFn(),
  });

  const rows = (data as any[]).filter((r) => {
    if (!q.trim()) return true;
    const hay = `${r.finding_key} ${r.title ?? ""} ${r.admin_email ?? ""} ${r.scanner_name ?? ""}`.toLowerCase();
    return hay.includes(q.toLowerCase());
  });

  const record = useMutation({
    mutationFn: (payload: any) => recordFn({ data: payload }),
    onSuccess: () => {
      toast.success("Audit entry recorded");
      qc.invalidateQueries({ queryKey: ["admin", "security-audit"] });
      setOpen(false);
    },
    onError: (e) => notifyError(e),
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="font-mono text-[11px] uppercase tracking-[0.22em] text-muted-foreground">
            // security audit
          </div>
          <h2 className="mt-1 font-display text-2xl">Fixes applied by admins</h2>
        </div>
        <div className="flex w-full flex-wrap gap-2 sm:w-auto">
          <Input
            placeholder="Search finding, admin, scanner…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            className="w-full min-w-0 sm:w-72"
          />
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
              <Button size="sm">Record fix</Button>
            </DialogTrigger>
            <RecordFixDialog
              onSubmit={(payload) => record.mutate(payload)}
              pending={record.isPending}
            />
          </Dialog>
        </div>
      </div>

      {isLoading ? (
        <p className="text-sm text-muted-foreground">Loading…</p>
      ) : rows.length === 0 ? (
        <div className="rounded-md border border-border bg-card p-8 text-center text-sm text-muted-foreground">
          No audit entries yet.
        </div>
      ) : (
        <div className="overflow-x-auto rounded-md border border-border bg-card">
          <table className="w-full text-sm">
            <thead className="bg-secondary/40 text-left font-mono text-[11px] uppercase tracking-[0.16em] text-muted-foreground">
              <tr>
                <th className="px-4 py-3">When</th>
                <th className="px-4 py-3">Admin</th>
                <th className="px-4 py-3">Finding</th>
                <th className="px-4 py-3">Severity</th>
                <th className="px-4 py-3">Action</th>
                <th className="px-4 py-3">Summary</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {rows.map((r: any) => (
                <tr key={r.id} className="align-top">
                  <td className="whitespace-nowrap px-4 py-3 font-mono text-xs text-muted-foreground">
                    {new Date(r.created_at).toLocaleString()}
                  </td>
                  <td className="px-4 py-3 text-xs">{r.admin_email ?? r.admin_user_id.slice(0, 8)}</td>
                  <td className="px-4 py-3">
                    <div className="font-mono text-xs text-foreground">{r.finding_key}</div>
                    {r.title && <div className="text-xs text-muted-foreground">{r.title}</div>}
                    {r.scanner_name && (
                      <div className="mt-1 font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                        {r.scanner_name}
                      </div>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    {r.severity && <Badge variant="outline">{r.severity}</Badge>}
                  </td>
                  <td className="px-4 py-3">
                    <Badge variant={r.action === "fixed" ? "default" : "secondary"}>
                      {r.action}
                    </Badge>
                  </td>
                  <td className="px-4 py-3 text-xs">
                    {r.summary && <div className="max-w-md text-foreground/90">{r.summary}</div>}
                    {r.changes && Object.keys(r.changes).length > 0 && (
                      <pre className="mt-2 max-w-md overflow-x-auto rounded bg-secondary/40 p-2 font-mono text-[10px] text-muted-foreground">
{JSON.stringify(r.changes, null, 2)}
                      </pre>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function RecordFixDialog({
  onSubmit,
  pending,
}: {
  onSubmit: (payload: any) => void;
  pending: boolean;
}) {
  const [findingKey, setFindingKey] = useState("");
  const [scannerName, setScannerName] = useState("");
  const [title, setTitle] = useState("");
  const [severity, setSeverity] = useState("");
  const [action, setAction] = useState<"fixed" | "ignored">("fixed");
  const [summary, setSummary] = useState("");
  const [changesText, setChangesText] = useState("");

  return (
    <DialogContent className="max-w-lg">
      <DialogHeader>
        <DialogTitle>Record security fix</DialogTitle>
      </DialogHeader>
      <div className="space-y-3">
        <div>
          <Label>Finding key</Label>
          <Input value={findingKey} onChange={(e) => setFindingKey(e.target.value)} placeholder="SUPA_rls_policy_always_true" />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <Label>Scanner</Label>
            <Input value={scannerName} onChange={(e) => setScannerName(e.target.value)} placeholder="supabase" />
          </div>
          <div>
            <Label>Severity</Label>
            <Input value={severity} onChange={(e) => setSeverity(e.target.value)} placeholder="high" />
          </div>
        </div>
        <div>
          <Label>Title</Label>
          <Input value={title} onChange={(e) => setTitle(e.target.value)} />
        </div>
        <div>
          <Label>Action</Label>
          <div className="flex gap-2">
            {(["fixed", "ignored"] as const).map((a) => (
              <Button
                key={a}
                type="button"
                size="sm"
                variant={action === a ? "default" : "outline"}
                onClick={() => setAction(a)}
              >
                {a}
              </Button>
            ))}
          </div>
        </div>
        <div>
          <Label>Summary</Label>
          <Textarea value={summary} onChange={(e) => setSummary(e.target.value)} rows={3} />
        </div>
        <div>
          <Label>Changes (JSON)</Label>
          <Textarea
            value={changesText}
            onChange={(e) => setChangesText(e.target.value)}
            rows={4}
            placeholder='{"migration": "...", "policy": "..."}'
            className="font-mono text-xs"
          />
        </div>
      </div>
      <DialogFooter>
        <Button
          disabled={pending || !findingKey.trim()}
          onClick={() => {
            let changes: Record<string, unknown> = {};
            if (changesText.trim()) {
              try {
                changes = JSON.parse(changesText);
              } catch {
                toast.error("Changes must be valid JSON");
                return;
              }
            }
            onSubmit({
              finding_key: findingKey.trim(),
              scanner_name: scannerName.trim() || undefined,
              title: title.trim() || undefined,
              severity: severity.trim() || undefined,
              action,
              summary: summary.trim() || undefined,
              changes,
            });
          }}
        >
          {pending ? "Saving…" : "Save entry"}
        </Button>
      </DialogFooter>
    </DialogContent>
  );
}