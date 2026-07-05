import { memo } from "react";
import { Link } from "@tanstack/react-router";
import { Share2, FileText, Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { StatusDot } from "@/components/StatusDot";
import { exportCsv } from "./utils";

export const ScanHeader = memo(function ScanHeader({
  scan, prevAt,
}: {
  scan: { id: string; url: string; type: string; status: string; created_at: string; results: any };
  prevAt: string | null | undefined;
}) {
  return (
    <div className="mt-6 border border-border bg-card">
      <div className="flex items-center justify-between border-b border-border px-5 py-2.5">
        <span className="font-mono text-[11px] uppercase tracking-[0.2em] text-muted-foreground">
          scan · {scan.type}
        </span>
        <StatusDot status={scan.status as any} />
      </div>
      <div className="p-6">
        <h1 className="font-display text-3xl tracking-tight break-all">{scan.url}</h1>
        <p className="mt-2 font-mono text-[11px] uppercase tracking-[0.16em] text-muted-foreground">
          started · {new Date(scan.created_at).toLocaleString()}
          {prevAt && <> · prev · {new Date(prevAt).toLocaleString()}</>}
        </p>
        {scan.status === "complete" && (
          <div className="no-print mt-5 flex flex-wrap gap-2">
            <Button asChild size="sm" variant="outline" className="font-mono">
              <Link to="/trust/$id" params={{ id: scan.id }} target="_blank">
                <Share2 className="h-4 w-4" /> public trust page
              </Link>
            </Button>
            <Button size="sm" variant="outline" className="font-mono" onClick={() => exportCsv(scan)}>
              <FileText className="h-4 w-4" /> export csv
            </Button>
            <Button size="sm" variant="outline" className="font-mono" onClick={() => window.print()}>
              <Download className="h-4 w-4" /> download pdf
            </Button>
          </div>
        )}
      </div>
    </div>
  );
});