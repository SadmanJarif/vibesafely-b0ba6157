import { RouteError } from "@/components/RouteError";
import { notifyError } from "@/lib/errors";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Gift, ArrowUpRight } from "lucide-react";
import { listUsers, setUserRole, setUserBanned, giftCredits } from "@/lib/admin.functions";

export const Route = createFileRoute("/_authenticated/admin/users")({
  component: AdminUsers,
  errorComponent: ({ error, reset }) => <RouteError error={error} reset={reset} />,
});

function AdminUsers() {
  const qc = useQueryClient();
  const listFn = useServerFn(listUsers);
  const roleFn = useServerFn(setUserRole);
  const banFn = useServerFn(setUserBanned);
  const giftFn = useServerFn(giftCredits);
  const [q, setQ] = useState("");

  const { data: users = [], isLoading } = useQuery({
    queryKey: ["admin", "users"],
    queryFn: () => listFn(),
  });

  const role = useMutation({
    mutationFn: (v: { user_id: string; role: "admin"; action: "grant" | "revoke" }) => roleFn({ data: v }),
    onSuccess: () => {
      toast.success("Role updated");
      qc.invalidateQueries({ queryKey: ["admin", "users"] });
    },
    onError: (e) => notifyError(e),
  });

  const ban = useMutation({
    mutationFn: (v: { user_id: string; banned: boolean }) => banFn({ data: v }),
    onSuccess: () => {
      toast.success("Saved");
      qc.invalidateQueries({ queryKey: ["admin", "users"] });
    },
    onError: (e) => notifyError(e),
  });

  const gift = useMutation({
    mutationFn: (v: { user_id: string; amount: number; note?: string }) => giftFn({ data: v }),
    onSuccess: (res: { ok: boolean; balance: number }) => {
      toast.success(`Credits updated · new balance ${res.balance}`);
      qc.invalidateQueries({ queryKey: ["admin", "users"] });
    },
    onError: (e) => notifyError(e),
  });

  const filtered = useMemo(() => {
    const term = q.trim().toLowerCase();
    if (!term) return users;
    return users.filter(
      (u: any) =>
        u.email?.toLowerCase().includes(term) ||
        u.display_name?.toLowerCase().includes(term) ||
        u.user_id?.toLowerCase().includes(term),
    );
  }, [users, q]);

  if (isLoading) return <p className="text-sm text-muted-foreground">Loading…</p>;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl tracking-tight">Users</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {filtered.length} of {users.length} · click any row to inspect.
          </p>
        </div>
        <Input
          placeholder="Search email, name, id…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          className="max-w-xs"
        />
      </div>
      <div className="overflow-hidden rounded-xl border border-border/60 bg-card">
      <table className="w-full text-sm">
        <thead className="bg-secondary/40 text-left font-mono text-xs uppercase text-muted-foreground">
          <tr>
            <th className="px-4 py-3">Email</th>
            <th className="px-4 py-3">Roles</th>
            <th className="px-4 py-3">Credits</th>
            <th className="px-4 py-3">Status</th>
            <th className="px-4 py-3 text-right">Actions</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border/60">
          {filtered.map((u: any) => {
            const isAdmin = u.roles.includes("admin") || u.roles.includes("superadmin");
            return (
              <tr key={u.user_id}>
                <td className="px-4 py-3">
                  <Link
                    to="/admin/users/$id"
                    params={{ id: u.user_id }}
                    className="group flex items-center gap-1.5 text-foreground hover:text-primary"
                  >
                    {u.email}
                    <ArrowUpRight className="h-3 w-3 opacity-0 transition-opacity group-hover:opacity-100" />
                  </Link>
                  <div className="text-xs text-muted-foreground">{u.display_name}</div>
                </td>
                <td className="px-4 py-3">
                  <div className="flex flex-wrap gap-1">
                    {u.roles.map((r: string) => (
                      <Badge key={r} variant="outline">{r}</Badge>
                    ))}
                  </div>
                </td>
                <td className="px-4 py-3 font-mono tabular-nums">{u.credits ?? 0}</td>
                <td className="px-4 py-3">
                  {u.banned ? <Badge variant="destructive">banned</Badge> : <Badge variant="outline">active</Badge>}
                </td>
                <td className="px-4 py-3 text-right">
                  <div className="flex justify-end gap-2">
                    <GiftCreditsDialog
                      email={u.email}
                      balance={u.credits ?? 0}
                      onSubmit={(amount, note) =>
                        gift.mutate({ user_id: u.user_id, amount, note: note || undefined })
                      }
                      pending={gift.isPending}
                    />
                    {u.roles.includes("superadmin") ? null : (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          role.mutate({ user_id: u.user_id, role: "admin", action: isAdmin ? "revoke" : "grant" })
                        }
                      >
                        {isAdmin ? "Revoke admin" : "Make admin"}
                      </Button>
                    )}
                    <Button
                      size="sm"
                      variant={u.banned ? "outline" : "destructive"}
                      onClick={() => ban.mutate({ user_id: u.user_id, banned: !u.banned })}
                      disabled={u.roles.includes("superadmin")}
                    >
                      {u.banned ? "Unban" : "Ban"}
                    </Button>
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      </div>
    </div>
  );
}

function GiftCreditsDialog({
  email,
  balance,
  onSubmit,
  pending,
}: {
  email: string;
  balance: number;
  onSubmit: (amount: number, note: string) => void;
  pending: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [amount, setAmount] = useState("10");
  const [note, setNote] = useState("");

  const handleReview = () => {
    const n = Number(amount);
    if (!Number.isFinite(n) || !Number.isInteger(n) || n === 0) {
      toast.error("Enter a non-zero whole number");
      return;
    }
    if (Math.abs(n) > 10000) {
      toast.error("Amount must be between -10,000 and 10,000");
      return;
    }
    setConfirmOpen(true);
  };

  const handleConfirm = () => {
    const n = Number(amount);
    onSubmit(n, note.trim());
    setConfirmOpen(false);
    setOpen(false);
    setAmount("10");
    setNote("");
  };

  const parsedAmount = Number(amount);
  const validPreview = Number.isFinite(parsedAmount) && Number.isInteger(parsedAmount) && parsedAmount !== 0;
  const nextBalance = validPreview ? Math.max(0, balance + parsedAmount) : balance;

  return (
    <>
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" variant="outline">
          <Gift className="mr-1.5 h-3.5 w-3.5" /> Gift credits
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Gift credits</DialogTitle>
          <DialogDescription>
            Adjust credits for <span className="font-mono">{email}</span>. Current balance: {balance}.
            Use a negative value to deduct credits.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div>
            <Label htmlFor="gift-amount">Amount</Label>
            <Input
              id="gift-amount"
              type="number"
              step="1"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="e.g. 25"
            />
          </div>
          <div>
            <Label htmlFor="gift-note">Reason (optional)</Label>
            <Input
              id="gift-note"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              maxLength={280}
              placeholder="Shown in the audit log"
            />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)} disabled={pending}>
            Cancel
          </Button>
          <Button onClick={handleReview} disabled={pending}>
            Review…
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
    <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            {validPreview && parsedAmount > 0 ? "Confirm gift" : "Confirm deduction"}
          </AlertDialogTitle>
          <AlertDialogDescription asChild>
            <div className="space-y-2 text-sm">
              <div>
                {validPreview && parsedAmount > 0 ? "Grant " : "Deduct "}
                <span className="font-mono font-semibold text-foreground">
                  {validPreview ? Math.abs(parsedAmount) : 0}
                </span>{" "}
                credits {validPreview && parsedAmount > 0 ? "to" : "from"}{" "}
                <span className="font-mono text-foreground">{email}</span>.
              </div>
              <div className="text-muted-foreground">
                Balance: <span className="font-mono">{balance}</span> →{" "}
                <span className="font-mono text-foreground">{nextBalance}</span>
              </div>
              {note.trim() ? (
                <div className="rounded-md border border-border/60 bg-secondary/40 px-3 py-2 text-foreground">
                  <span className="text-muted-foreground">Reason: </span>
                  {note.trim()}
                </div>
              ) : (
                <div className="text-xs text-muted-foreground">
                  No reason provided — this action will still be recorded in the audit log.
                </div>
              )}
            </div>
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={pending}>Back</AlertDialogCancel>
          <AlertDialogAction onClick={handleConfirm} disabled={pending || !validPreview}>
            {pending ? "Applying…" : "Confirm"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
    </>
  );
}