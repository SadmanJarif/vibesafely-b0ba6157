import { RouteError } from "@/components/RouteError";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  listCoupons,
  createCoupon,
  setCouponActive,
  deleteCoupon,
} from "@/lib/admin-extras.functions";
import { notifyError } from "@/lib/errors";

export const Route = createFileRoute("/_authenticated/admin/coupons")({
  component: AdminCoupons,
  errorComponent: ({ error, reset }) => <RouteError error={error} reset={reset} />,
});

function AdminCoupons() {
  const qc = useQueryClient();
  const listFn = useServerFn(listCoupons);
  const createFn = useServerFn(createCoupon);
  const activeFn = useServerFn(setCouponActive);
  const delFn = useServerFn(deleteCoupon);

  const { data = [] } = useQuery({
    queryKey: ["admin", "coupons"],
    queryFn: () => listFn(),
  });

  const invalidate = () => qc.invalidateQueries({ queryKey: ["admin", "coupons"] });

  const toggle = useMutation({
    mutationFn: (v: { id: string; active: boolean }) => activeFn({ data: v }),
    onSuccess: invalidate,
    onError: (e) => notifyError(e),
  });
  const del = useMutation({
    mutationFn: (id: string) => delFn({ data: { id } }),
    onSuccess: invalidate,
    onError: (e) => notifyError(e),
  });

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="font-display text-3xl tracking-tight">Coupons</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {data.length} coupon{data.length === 1 ? "" : "s"}
          </p>
        </div>
        <CreateCouponDialog onCreate={createFn} onCreated={invalidate} />
      </div>
      <div className="overflow-hidden rounded-xl border border-border/60 bg-card">
        <table className="w-full text-sm">
          <thead className="bg-secondary/40 text-left font-mono text-xs uppercase text-muted-foreground">
            <tr>
              <th className="px-4 py-3">Code</th>
              <th className="px-4 py-3">Type</th>
              <th className="px-4 py-3">Value</th>
              <th className="px-4 py-3">Plan</th>
              <th className="px-4 py-3">Redeemed</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border/60">
            {data.map((c: any) => (
              <tr key={c.id}>
                <td className="px-4 py-3 font-mono">{c.code}</td>
                <td className="px-4 py-3">{c.discount_type}</td>
                <td className="px-4 py-3 font-mono tabular-nums">
                  {c.discount_type === "percent"
                    ? `${c.discount_value}%`
                    : c.discount_type === "amount"
                      ? `$${(c.discount_value / 100).toFixed(2)}`
                      : c.discount_value}
                </td>
                <td className="px-4 py-3">{c.applies_to_plan_slug ?? "any"}</td>
                <td className="px-4 py-3 font-mono tabular-nums">
                  {c.redemption_count}
                  {c.max_redemptions ? ` / ${c.max_redemptions}` : ""}
                </td>
                <td className="px-4 py-3">
                  {c.active ? (
                    <Badge variant="outline">active</Badge>
                  ) : (
                    <Badge variant="destructive">off</Badge>
                  )}
                </td>
                <td className="px-4 py-3 text-right">
                  <div className="flex justify-end gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        toggle.mutate({ id: c.id, active: !c.active })
                      }
                    >
                      {c.active ? "Disable" : "Enable"}
                    </Button>
                    <Button
                      size="sm"
                      variant="destructive"
                      onClick={() => {
                        if (confirm(`Delete coupon ${c.code}?`))
                          del.mutate(c.id);
                      }}
                    >
                      Delete
                    </Button>
                  </div>
                </td>
              </tr>
            ))}
            {data.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-sm text-muted-foreground">
                  No coupons yet.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function CreateCouponDialog({
  onCreate,
  onCreated,
}: {
  onCreate: (args: any) => Promise<any>;
  onCreated: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [code, setCode] = useState("");
  const [type, setType] = useState<"percent" | "amount" | "free_plan" | "credits">("percent");
  const [value, setValue] = useState("20");
  const [plan, setPlan] = useState("");
  const [maxRedemptions, setMaxRedemptions] = useState("");
  const [maxPerUser, setMaxPerUser] = useState("1");
  const [assignedUserId, setAssignedUserId] = useState("");

  const submit = async () => {
    try {
      const payload: any = {
        discount_type: type,
        discount_value: Number(value),
        max_per_user: Number(maxPerUser),
        active: true,
      };
      if (code.trim()) payload.code = code.trim();
      if (plan.trim()) payload.applies_to_plan_slug = plan.trim();
      if (maxRedemptions) payload.max_redemptions = Number(maxRedemptions);
      if (assignedUserId.trim()) payload.assigned_user_id = assignedUserId.trim();
      const res = await onCreate({ data: payload });
      toast.success(`Coupon ${res.code} created`);
      onCreated();
      setOpen(false);
    } catch (e: any) {
      notifyError(e);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button>Create coupon</Button>
      </DialogTrigger>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>New coupon</DialogTitle>
        </DialogHeader>
        <div className="grid grid-cols-2 gap-3">
          <div className="col-span-2">
            <Label>Code (blank = auto)</Label>
            <Input value={code} onChange={(e) => setCode(e.target.value)} placeholder="LAUNCH20" />
          </div>
          <div>
            <Label>Type</Label>
            <Select value={type} onValueChange={(v) => setType(v as any)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="percent">Percent off</SelectItem>
                <SelectItem value="amount">Fixed amount (cents)</SelectItem>
                <SelectItem value="free_plan">Free plan (days)</SelectItem>
                <SelectItem value="credits">Credits</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label>Value</Label>
            <Input type="number" value={value} onChange={(e) => setValue(e.target.value)} />
          </div>
          <div>
            <Label>Applies to plan (slug)</Label>
            <Input value={plan} onChange={(e) => setPlan(e.target.value)} placeholder="any" />
          </div>
          <div>
            <Label>Max redemptions</Label>
            <Input type="number" value={maxRedemptions} onChange={(e) => setMaxRedemptions(e.target.value)} placeholder="unlimited" />
          </div>
          <div>
            <Label>Max per user</Label>
            <Input type="number" value={maxPerUser} onChange={(e) => setMaxPerUser(e.target.value)} />
          </div>
          <div>
            <Label>Assigned user id (personal)</Label>
            <Input value={assignedUserId} onChange={(e) => setAssignedUserId(e.target.value)} placeholder="optional uuid" />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
          <Button onClick={submit}>Create</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}