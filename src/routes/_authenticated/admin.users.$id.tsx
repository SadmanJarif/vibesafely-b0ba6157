import { RouteError } from "@/components/RouteError";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ArrowLeft } from "lucide-react";
import { getUserDetail, setUserTier } from "@/lib/admin-extras.functions";
import { setUserBanned, giftCredits } from "@/lib/admin.functions";
import { notifyError } from "@/lib/errors";
import { ConfirmActionDialog } from "@/components/admin/ConfirmActionDialog";

export const Route = createFileRoute("/_authenticated/admin/users/$id")({
  component: UserDetail,
  errorComponent: ({ error, reset }) => <RouteError error={error} reset={reset} />,
});

function fmtMoney(cents: number) {
  return `$${(cents / 100).toFixed(2)}`;
}

function UserDetail() {
  const { id } = Route.useParams();
  const qc = useQueryClient();
  const getFn = useServerFn(getUserDetail);
  const tierFn = useServerFn(setUserTier);
  const banFn = useServerFn(setUserBanned);
  const giftFn = useServerFn(giftCredits);

  const { data, isLoading } = useQuery({
    queryKey: ["admin", "user", id],
    queryFn: () => getFn({ data: { user_id: id } }),
  });

  const invalidate = () =>
    qc.invalidateQueries({ queryKey: ["admin", "user", id] });

  const tier = useMutation({
    mutationFn: (v: { tier_slug: string; reason: string }) =>
      tierFn({ data: { user_id: id, tier_slug: v.tier_slug, reason: v.reason } }),
    onSuccess: () => {
      toast.success("Plan updated");
      invalidate();
    },
    onError: (e) => notifyError(e),
  });

  const ban = useMutation({
    mutationFn: (v: { banned: boolean; reason: string }) =>
      banFn({ data: { user_id: id, banned: v.banned, reason: v.reason } }),
    onSuccess: () => {
      toast.success("Saved");
      invalidate();
    },
    onError: (e) => notifyError(e),
  });

  const [creditAmt, setCreditAmt] = useState("10");
  const gift = useMutation({
    mutationFn: (v: { amount: number; reason: string }) =>
      giftFn({ data: { user_id: id, amount: v.amount, note: v.reason } }),
    onSuccess: () => {
      toast.success("Credits updated");
      invalidate();
    },
    onError: (e) => notifyError(e),
  });

  const [pendingTier, setPendingTier] = useState<string | null>(null);
  const [confirmBan, setConfirmBan] = useState(false);
  const [confirmCredits, setConfirmCredits] = useState(false);

  if (isLoading || !data) return <p className="text-sm text-muted-foreground">Loading…</p>;

  const p = data.profile as any;
  const sub = data.subscription as any;
  const s = data.stats as any;

  return (
    <div className="space-y-6">
      <Link
        to="/admin/users"
        className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.16em] text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="h-3 w-3" /> All users
      </Link>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl tracking-tight">{p?.email}</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {p?.display_name ?? "—"} · joined{" "}
            {p?.created_at ? new Date(p.created_at).toLocaleDateString() : "—"}
            {s.primary_country ? ` · ${s.primary_country}` : ""}
          </p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {(data.roles ?? []).map((r: string) => (
              <Badge key={r} variant="outline">{r}</Badge>
            ))}
            {p?.banned ? <Badge variant="destructive">banned</Badge> : null}
            {sub?.tier_slug ? <Badge>{sub.tier_slug}</Badge> : <Badge variant="outline">free</Badge>}
          </div>
        </div>
        <div className="flex gap-2">
          <Button
            variant={p?.banned ? "outline" : "destructive"}
            onClick={() => setConfirmBan(true)}
          >
            {p?.banned ? "Unban" : "Ban"}
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Kpi label="Lifetime scans" value={s.lifetime_scans} />
        <Kpi label="Current scans" value={s.current_scans} />
        <Kpi label="Deleted scans" value={s.deleted_scans} />
        <Kpi label="Unique URLs" value={s.unique_urls} />
        <Kpi label="Lifetime revenue" value={fmtMoney(s.lifetime_revenue_cents)} />
        <Kpi label="Credits" value={p?.credits ?? 0} />
        <Kpi label="Purchases" value={data.purchases.length} />
        <Kpi label="IP events" value={data.ip_events.length} />
      </div>

      <Tabs defaultValue="scans">
        <TabsList>
          <TabsTrigger value="scans">Scans</TabsTrigger>
          <TabsTrigger value="urls">Scanned URLs</TabsTrigger>
          <TabsTrigger value="purchases">Purchases</TabsTrigger>
          <TabsTrigger value="ips">IPs</TabsTrigger>
          <TabsTrigger value="coupons">Coupons</TabsTrigger>
          <TabsTrigger value="actions">Actions</TabsTrigger>
        </TabsList>

        <TabsContent value="scans">
          <SimpleTable
            columns={["URL", "Type", "Status", "Created"]}
            rows={data.scans.map((r: any) => [
              r.url,
              r.type,
              r.status,
              new Date(r.created_at).toLocaleString(),
            ])}
          />
        </TabsContent>
        <TabsContent value="urls">
          <SimpleTable
            columns={["URL"]}
            rows={(data.scanned_urls ?? []).map((u: string) => [u])}
          />
        </TabsContent>
        <TabsContent value="purchases">
          <SimpleTable
            columns={["Plan", "Amount", "Status", "Order", "When"]}
            rows={data.purchases.map((r: any) => [
              r.plan_slug ?? "—",
              fmtMoney(r.amount_cents ?? 0),
              r.status,
              r.creem_order_id ?? "—",
              new Date(r.created_at).toLocaleString(),
            ])}
          />
        </TabsContent>
        <TabsContent value="ips">
          <SimpleTable
            columns={["IP", "Country", "City", "Event", "When"]}
            rows={data.ip_events.map((r: any) => [
              r.ip,
              r.country ?? "—",
              r.city ?? "—",
              r.event_type,
              new Date(r.created_at).toLocaleString(),
            ])}
          />
        </TabsContent>
        <TabsContent value="coupons">
          <SimpleTable
            columns={["Coupon", "Amount", "Order", "When"]}
            rows={data.coupon_redemptions.map((r: any) => [
              r.coupon_id,
              fmtMoney(r.amount_cents ?? 0),
              r.order_id ?? "—",
              new Date(r.redeemed_at).toLocaleString(),
            ])}
          />
        </TabsContent>

        <TabsContent value="actions">
          <div className="grid gap-4 md:grid-cols-2">
            <div className="rounded-xl border border-border/60 bg-card p-5">
              <p className="font-mono text-xs uppercase text-muted-foreground">
                Change plan
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                {["free", "starter", "deep", "continuous", "pro", "team"].map(
                  (slug) => (
                    <Button
                      key={slug}
                      size="sm"
                      variant={sub?.tier_slug === slug ? "default" : "outline"}
                      disabled={tier.isPending}
                      onClick={() => setPendingTier(slug)}
                    >
                      {slug}
                    </Button>
                  ),
                )}
              </div>
              <p className="mt-2 text-xs text-muted-foreground">
                Grants the plan for 31 days without a Creem charge. Overrides
                the current subscription row.
              </p>
            </div>
            <div className="rounded-xl border border-border/60 bg-card p-5">
              <Label htmlFor="cred">Gift or deduct credits</Label>
              <div className="mt-2 flex gap-2">
                <Input
                  id="cred"
                  type="number"
                  value={creditAmt}
                  onChange={(e) => setCreditAmt(e.target.value)}
                />
                <Button
                  disabled={gift.isPending}
                  onClick={() => {
                    const n = Number(creditAmt);
                    if (Number.isInteger(n) && n !== 0) setConfirmCredits(true);
                    else toast.error("Enter a non-zero integer");
                  }}
                >
                  Apply
                </Button>
              </div>
              <p className="mt-2 text-xs text-muted-foreground">
                Balance: {p?.credits ?? 0}
              </p>
            </div>
          </div>
        </TabsContent>
      </Tabs>

      <ConfirmActionDialog
        open={pendingTier !== null}
        onOpenChange={(o) => { if (!o) setPendingTier(null); }}
        title={`Change plan to "${pendingTier}"`}
        description={
          <>
            Grants <strong>{pendingTier}</strong> for 31 days without a Creem
            charge and overrides the current subscription. Reason is written to
            the admin audit log.
          </>
        }
        confirmLabel="Change plan"
        pending={tier.isPending}
        onConfirm={(reason) => {
          if (!pendingTier) return;
          tier.mutate(
            { tier_slug: pendingTier, reason },
            { onSettled: () => setPendingTier(null) },
          );
        }}
      />

      <ConfirmActionDialog
        open={confirmBan}
        onOpenChange={setConfirmBan}
        title={p?.banned ? "Unban this user?" : "Ban this user?"}
        description={
          p?.banned
            ? "Restores account access. Reason is recorded to the audit log."
            : "Blocks the user from signing in and using the app. Reason is recorded to the audit log."
        }
        confirmLabel={p?.banned ? "Unban user" : "Ban user"}
        destructive={!p?.banned}
        pending={ban.isPending}
        onConfirm={(reason) => {
          ban.mutate(
            { banned: !p?.banned, reason },
            { onSettled: () => setConfirmBan(false) },
          );
        }}
      />

      <ConfirmActionDialog
        open={confirmCredits}
        onOpenChange={setConfirmCredits}
        title={Number(creditAmt) > 0 ? "Gift credits" : "Deduct credits"}
        description={
          <>
            Adjust balance by <strong>{creditAmt}</strong> credit
            {Math.abs(Number(creditAmt)) === 1 ? "" : "s"}. Current balance:{" "}
            {p?.credits ?? 0}. Reason is stored alongside the credit grant.
          </>
        }
        confirmLabel="Apply change"
        destructive={Number(creditAmt) < 0}
        pending={gift.isPending}
        onConfirm={(reason) => {
          const n = Number(creditAmt);
          gift.mutate(
            { amount: n, reason },
            { onSettled: () => setConfirmCredits(false) },
          );
        }}
      />
    </div>
  );
}

function Kpi({ label, value }: { label: string; value: number | string }) {
  return (
    <div className="rounded-xl border border-border/60 bg-card p-4">
      <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-muted-foreground">
        {label}
      </p>
      <p className="mt-1.5 font-mono text-xl font-semibold tabular-nums">
        {value}
      </p>
    </div>
  );
}

function SimpleTable({
  columns,
  rows,
}: {
  columns: string[];
  rows: (string | number)[][];
}) {
  if (rows.length === 0) {
    return (
      <p className="rounded-xl border border-border/60 bg-card p-8 text-center text-sm text-muted-foreground">
        No records.
      </p>
    );
  }
  return (
    <div className="overflow-hidden rounded-xl border border-border/60 bg-card">
      <table className="w-full text-sm">
        <thead className="bg-secondary/40 text-left font-mono text-xs uppercase text-muted-foreground">
          <tr>
            {columns.map((c) => (
              <th key={c} className="px-4 py-3">
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-border/60">
          {rows.map((r, i) => (
            <tr key={i}>
              {r.map((cell, j) => (
                <td key={j} className="max-w-xs truncate px-4 py-2.5 font-mono text-xs">
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}