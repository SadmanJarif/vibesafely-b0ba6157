import { RouteError } from "@/components/RouteError";
import { notifyError } from "@/lib/errors";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { listUsers, setUserRole, setUserBanned } from "@/lib/admin.functions";

export const Route = createFileRoute("/_authenticated/admin/users")({
  component: AdminUsers,
  errorComponent: ({ error, reset }) => <RouteError error={error} reset={reset} />,
});

function AdminUsers() {
  const qc = useQueryClient();
  const listFn = useServerFn(listUsers);
  const roleFn = useServerFn(setUserRole);
  const banFn = useServerFn(setUserBanned);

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

  if (isLoading) return <p className="text-sm text-muted-foreground">Loading…</p>;

  return (
    <div className="overflow-hidden rounded-xl border border-border/60 bg-card">
      <table className="w-full text-sm">
        <thead className="bg-secondary/40 text-left font-mono text-xs uppercase text-muted-foreground">
          <tr>
            <th className="px-4 py-3">Email</th>
            <th className="px-4 py-3">Roles</th>
            <th className="px-4 py-3">Status</th>
            <th className="px-4 py-3 text-right">Actions</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border/60">
          {users.map((u: any) => {
            const isAdmin = u.roles.includes("admin") || u.roles.includes("superadmin");
            return (
              <tr key={u.user_id}>
                <td className="px-4 py-3">
                  <div>{u.email}</div>
                  <div className="text-xs text-muted-foreground">{u.display_name}</div>
                </td>
                <td className="px-4 py-3">
                  <div className="flex flex-wrap gap-1">
                    {u.roles.map((r: string) => (
                      <Badge key={r} variant="outline">{r}</Badge>
                    ))}
                  </div>
                </td>
                <td className="px-4 py-3">
                  {u.banned ? <Badge variant="destructive">banned</Badge> : <Badge variant="outline">active</Badge>}
                </td>
                <td className="px-4 py-3 text-right">
                  <div className="flex justify-end gap-2">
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
  );
}