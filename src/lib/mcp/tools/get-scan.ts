import { defineTool } from "@lovable.dev/mcp-js";
import { z } from "zod";
import { notAuthenticated, supabaseForUser } from "../supabase";

export default defineTool({
  name: "get_scan",
  title: "Get scan details",
  description:
    "Fetch a single VibeSafely scan (metadata, grade, score, and correlated findings) that belongs to the signed-in user.",
  inputSchema: {
    scan_id: z.string().uuid().describe("The scan's UUID."),
  },
  annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
  handler: async ({ scan_id }, ctx) => {
    if (!ctx.isAuthenticated()) return notAuthenticated();
    const supabase = supabaseForUser(ctx);
    const { data, error } = await supabase
      .from("scans")
      .select(
        "id,url,type,status,grade,score,started_at,finished_at,created_at,correlated_findings,error"
      )
      .eq("id", scan_id)
      .maybeSingle();
    if (error) {
      return { content: [{ type: "text", text: error.message }], isError: true };
    }
    if (!data) {
      return {
        content: [{ type: "text", text: `No scan found with id ${scan_id}` }],
        isError: true,
      };
    }
    return {
      content: [{ type: "text", text: JSON.stringify(data, null, 2) }],
      structuredContent: { scan: data },
    };
  },
});