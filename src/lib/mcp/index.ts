import { auth, defineMcp } from "@lovable.dev/mcp-js";
import listScansTool from "./tools/list-scans";
import getScanTool from "./tools/get-scan";
import whoamiTool from "./tools/whoami";

// Build the OAuth issuer from the direct Supabase host. Reading
// `import.meta.env.VITE_SUPABASE_PROJECT_ID` lets Vite inline the ref as a
// literal so the value survives publish (the runtime SUPABASE_URL is
// rewritten to a `.lovable.cloud` proxy that mcp-js would reject).
const projectRef = import.meta.env.VITE_SUPABASE_PROJECT_ID ?? "project-ref-unset";

export default defineMcp({
  name: "vibesafely-mcp",
  title: "VibeSafely",
  version: "0.1.0",
  instructions:
    "Read-only access to a VibeSafely account. Use `whoami` to confirm identity, `list_scans` to browse the signed-in user's security scans, and `get_scan` to fetch a specific scan's grade, score, and correlated findings.",
  auth: auth.oauth.issuer({
    issuer: `https://${projectRef}.supabase.co/auth/v1`,
    acceptedAudiences: "authenticated",
  }),
  tools: [whoamiTool, listScansTool, getScanTool],
});