import { createServerFn } from "@tanstack/react-start";
import { getRequestHeader } from "@tanstack/react-start/server";

export type PreferredIde = "lovable" | "cursor" | "bolt";

// Detects the IDE the user is most likely working from, based on the
// Referer and User-Agent of the request that loaded the scan page.
// Falls back to `lovable` which is our primary integration target.
export const detectPreferredIde = createServerFn({ method: "GET" }).handler(
  async (): Promise<PreferredIde> => {
    const ua = (getRequestHeader("user-agent") ?? "").toLowerCase();
    const ref = (getRequestHeader("referer") ?? "").toLowerCase();
    if (ref.includes("lovable.dev") || ref.includes("lovable.app")) return "lovable";
    if (ua.includes("cursor/") || ref.includes("cursor.sh") || ref.includes("cursor.com")) return "cursor";
    if (ua.includes("stackblitz") || ref.includes("stackblitz") || ref.includes("bolt.new")) return "bolt";
    return "lovable";
  },
);
