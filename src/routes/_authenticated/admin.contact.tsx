import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { Trash2, CheckCircle2, Eye, Mail, Loader2, RefreshCw } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export const Route = createFileRoute("/_authenticated/admin/contact")({
  component: AdminContact,
});

type Row = {
  id: string;
  email: string;
  topic: string;
  message: string;
  status: "new" | "reviewed" | "completed";
  user_id: string | null;
  created_at: string;
};

type StatusFilter = "all" | "new" | "reviewed" | "completed";

function AdminContact() {
  const qc = useQueryClient();
  const [status, setStatus] = useState<StatusFilter>("all");
  const [expanded, setExpanded] = useState<string | null>(null);

  const { data, isLoading, isFetching, refetch } = useQuery({
    queryKey: ["admin", "contact-submissions", status],
    queryFn: async (): Promise<Row[]> => {
      let q = supabase
        .from("contact_submissions")
        .select("id,email,topic,message,status,user_id,created_at")
        .order("created_at", { ascending: false })
        .limit(500);
      if (status !== "all") q = q.eq("status", status);
      const { data, error } = await q;
      if (error) throw error;
      return (data ?? []) as Row[];
    },
  });

  const setStatusMut = useMutation({
    mutationFn: async ({ id, next }: { id: string; next: Row["status"] }) => {
      const { error } = await supabase
        .from("contact_submissions")
        .update({ status: next })
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admin", "contact-submissions"] });
      toast.success("Updated");
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Failed"),
  });

  const deleteMut = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("contact_submissions").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admin", "contact-submissions"] });
      toast.success("Deleted");
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Failed"),
  });

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="text-sm text-muted-foreground">
          Contact form submissions from the public site.
        </div>
        <div className="flex items-center gap-2">
          <Select value={status} onValueChange={(v) => setStatus(v as StatusFilter)}>
            <SelectTrigger className="w-[160px] font-mono text-[11px] uppercase tracking-[0.16em]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All statuses</SelectItem>
              <SelectItem value="new">New</SelectItem>
              <SelectItem value="reviewed">Reviewed</SelectItem>
              <SelectItem value="completed">Completed</SelectItem>
            </SelectContent>
          </Select>
          <Button variant="outline" size="sm" onClick={() => refetch()} disabled={isFetching}>
            <RefreshCw className={`mr-2 h-3.5 w-3.5 ${isFetching ? "animate-spin" : ""}`} />
            Refresh
          </Button>
        </div>
      </div>

      <div className="mt-6 overflow-hidden rounded-md border border-border">
        {isLoading ? (
          <div className="flex items-center justify-center py-16 text-muted-foreground">
            <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Loading…
          </div>
        ) : !data || data.length === 0 ? (
          <div className="py-16 text-center text-sm text-muted-foreground">
            No submissions{status === "all" ? " yet" : ` with status "${status}"`}.
          </div>
        ) : (
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="border-b border-border bg-card/40 text-left font-mono text-[10px] uppercase tracking-[0.18em] text-muted-foreground">
                <th className="px-4 py-3">When</th>
                <th className="px-4 py-3">Email</th>
                <th className="px-4 py-3">Topic</th>
                <th className="px-4 py-3">Message</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {data.map((r) => {
                const isOpen = expanded === r.id;
                return (
                  <>
                    <tr key={r.id} className="border-b border-border/60 align-top">
                      <td className="whitespace-nowrap px-4 py-3 font-mono text-[11px] text-muted-foreground">
                        {new Date(r.created_at).toLocaleString()}
                      </td>
                      <td className="px-4 py-3">
                        <a
                          href={`mailto:${r.email}`}
                          className="inline-flex items-center gap-1.5 font-mono text-[12px] text-foreground hover:text-primary"
                        >
                          <Mail className="h-3 w-3" /> {r.email}
                        </a>
                        {r.user_id && (
                          <div className="mt-1 font-mono text-[10px] text-muted-foreground">
                            signed-in user
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <span className="rounded-sm border border-border bg-background/60 px-2 py-0.5 font-mono text-[10px] uppercase tracking-[0.16em] text-foreground/80">
                          {r.topic}
                        </span>
                      </td>
                      <td className="max-w-md px-4 py-3">
                        <div className={isOpen ? "whitespace-pre-wrap" : "line-clamp-2"}>
                          {r.message}
                        </div>
                        {r.message.length > 140 && (
                          <button
                            type="button"
                            onClick={() => setExpanded(isOpen ? null : r.id)}
                            className="mt-1 font-mono text-[10px] uppercase tracking-[0.16em] text-primary hover:underline"
                          >
                            {isOpen ? "collapse" : "expand"}
                          </button>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge status={r.status} />
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap items-center justify-end gap-1.5">
                          {r.status !== "reviewed" && (
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={setStatusMut.isPending}
                              onClick={() => setStatusMut.mutate({ id: r.id, next: "reviewed" })}
                            >
                              <Eye className="mr-1 h-3 w-3" /> Reviewed
                            </Button>
                          )}
                          {r.status !== "completed" && (
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={setStatusMut.isPending}
                              onClick={() => setStatusMut.mutate({ id: r.id, next: "completed" })}
                            >
                              <CheckCircle2 className="mr-1 h-3 w-3" /> Completed
                            </Button>
                          )}
                          {r.status !== "new" && (
                            <Button
                              size="sm"
                              variant="ghost"
                              disabled={setStatusMut.isPending}
                              onClick={() => setStatusMut.mutate({ id: r.id, next: "new" })}
                            >
                              Reopen
                            </Button>
                          )}
                          <Button
                            size="sm"
                            variant="ghost"
                            className="text-destructive hover:text-destructive"
                            disabled={deleteMut.isPending}
                            onClick={() => {
                              if (confirm("Delete this submission? This cannot be undone.")) {
                                deleteMut.mutate(r.id);
                              }
                            }}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  </>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}

function StatusBadge({ status }: { status: Row["status"] }) {
  const cls =
    status === "new"
      ? "border-primary/60 bg-primary/10 text-primary"
      : status === "reviewed"
        ? "border-[color:var(--sev-medium)]/60 bg-[color:var(--sev-medium)]/10 text-foreground"
        : "border-border bg-background/60 text-muted-foreground";
  return (
    <span className={`rounded-sm border px-2 py-0.5 font-mono text-[10px] uppercase tracking-[0.16em] ${cls}`}>
      {status}
    </span>
  );
}
