import { defineTool } from "@lovable.dev/mcp-js";
import { notAuthenticated } from "../supabase";

export default defineTool({
  name: "whoami",
  title: "Who am I",
  description:
    "Returns the signed-in VibeSafely user's id and email — useful to verify the MCP connection is authenticated.",
  inputSchema: {},
  annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
  handler: async (_input, ctx) => {
    if (!ctx.isAuthenticated()) return notAuthenticated();
    const payload = {
      user_id: ctx.getUserId(),
      email: ctx.getUserEmail(),
      client_id: ctx.getClientId(),
    };
    return {
      content: [{ type: "text", text: JSON.stringify(payload, null, 2) }],
      structuredContent: payload,
    };
  },
});