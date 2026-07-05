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
import { Switch } from "@/components/ui/switch";
import { supabase } from "@/integrations/supabase/client";
import { upsertPlan } from "@/lib/admin.functions";

export const Route = createFileRoute("/_authenticated/admin/plans")({
  component: AdminPlans,
  errorComponent: ({ error, reset }) => <RouteError error={error} reset={reset} />,
});

function AdminPlans() {
  const qc = useQueryClient();
  const fn = useServerFn(upsertPlan);
  const { data: plans = [], isLoading } = useQuery({
    queryKey: ["admin", "plans"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("plans")
        .select("*")
        .order("sort_order");
      if (error) throw error;
      return data;
    },
  });
  const save = useMutation({
    mutationFn: (v: any) => fn({ data: v }),
    onSuccess: () => {
      toast.success("Saved");
      qc.invalidateQueries({ queryKey: ["admin", "plans"] });
      qc.invalidateQueries({ queryKey: ["plans", "public"] });
    },
    onError: (e) => notifyError(e),
  });

  if (isLoading) return <p className="text-sm text-muted-foreground">Loading…</p>;

  return (
    <div className="grid gap-4 md:grid-cols-3">
      {plans.map((p) => (
        <PlanCard key={p.id} plan={p} onSave={(d) => save.mutate(d)} saving={save.isPending} />
      ))}
    </div>
  );
}

function PlanCard({ plan, onSave, saving }: { plan: any; onSave: (d: any) => void; saving: boolean }) {
  const [name, setName] = useState(plan.name);
  const [desc, setDesc] = useState(plan.description ?? "");
  const [price, setPrice] = useState(String(plan.price_cents));
  const [active, setActive] = useState(plan.active);

  return (
    <div className="rounded-xl border border-border/60 bg-card p-5 space-y-3">
      <div>
        <Label>Name</Label>
        <Input value={name} onChange={(e) => setName(e.target.value)} />
      </div>
      <div>
        <Label>Description</Label>
        <Input value={desc} onChange={(e) => setDesc(e.target.value)} />
      </div>
      <div>
        <Label>Price (cents)</Label>
        <Input type="number" value={price} onChange={(e) => setPrice(e.target.value)} />
      </div>
      <div className="flex items-center gap-2">
        <Switch checked={active} onCheckedChange={setActive} />
        <span className="text-sm">Active</span>
      </div>
      <div className="text-xs text-muted-foreground font-mono">slug: {plan.slug} · interval: {plan.interval}</div>
      <Button
        disabled={saving}
        onClick={() =>
          onSave({
            id: plan.id,
            slug: plan.slug,
            name,
            description: desc,
            price_cents: parseInt(price, 10) || 0,
            interval: plan.interval,
            features: Array.isArray(plan.features) ? plan.features : [],
            active,
            sort_order: plan.sort_order,
          })
        }
        className="w-full"
      >
        Save
      </Button>
    </div>
  );
}