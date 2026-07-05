import { toast } from "sonner";

/**
 * Normalize any thrown value into a user-friendly message.
 *
 * - Recognizes Zod issues, PostgREST errors, standard Errors, and unknowns.
 * - Never leaks stack traces or provider-specific noise into the UI.
 */
export function friendlyMessage(err: unknown, fallback = "Something went wrong."): string {
  if (!err) return fallback;

  // Zod-shaped issues (from .parse())
  if (typeof err === "object" && err !== null && "issues" in err) {
    const issues = (err as { issues?: Array<{ message?: string; path?: (string | number)[] }> }).issues;
    if (Array.isArray(issues) && issues.length) {
      const first = issues[0];
      const path = Array.isArray(first?.path) && first.path.length ? `${first.path.join(".")}: ` : "";
      return `${path}${first?.message ?? fallback}`;
    }
  }

  // PostgREST / Supabase-shaped errors
  if (typeof err === "object" && err !== null && "message" in err) {
    const anyErr = err as { message?: string; code?: string; status?: number };
    const status = anyErr.status;
    if (status === 401 || anyErr.code === "PGRST301") return "Please sign in and try again.";
    if (status === 403 || anyErr.code === "42501") return "You don't have permission to do that.";
    if (status === 404 || anyErr.code === "PGRST116") return "We couldn't find that item.";
    if (status && status >= 500) return "Our service had a hiccup. Please try again in a moment.";
    if (typeof anyErr.message === "string" && anyErr.message.trim()) {
      // Strip noisy prefixes like "Error: " or "TypeError: "
      return anyErr.message.replace(/^\w*Error:\s*/i, "");
    }
  }

  if (typeof err === "string" && err.trim()) return err;
  return fallback;
}

/** Fire a toast with a friendly message. Safe to call from any catch block. */
export function notifyError(err: unknown, fallback = "Something went wrong.") {
  const msg = friendlyMessage(err, fallback);
  toast.error(msg);
  // eslint-disable-next-line no-console
  if (typeof console !== "undefined") console.warn("[notifyError]", err);
  return msg;
}

/** Fire a success toast — thin wrapper for parity. */
export function notifySuccess(message: string, description?: string) {
  toast.success(message, description ? { description } : undefined);
}