import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

const subscribeInput = z.object({
  email: z.string().email().max(254),
  source: z.string().max(64).optional(),
});

export const subscribeToNewsletter = createServerFn({ method: "POST" })
  .inputValidator((data: unknown) => subscribeInput.parse(data))
  .handler(async ({ data }) => {
    const supabase = createClient<Database>(
      (process.env.SUPABASE_URL || import.meta.env.VITE_SUPABASE_URL)!,
      (process.env.SUPABASE_PUBLISHABLE_KEY ||
        import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY)!,
      {
        auth: {
          storage: undefined,
          persistSession: false,
          autoRefreshToken: false,
        },
      },
    );

    const email = data.email.trim().toLowerCase();
    const { error } = await supabase
      .from("newsletter_subscribers")
      .insert({ email, source: data.source ?? "landing" });

    // Treat duplicate email as success — user thinks they're subscribed.
    if (error && !/duplicate|unique/i.test(error.message)) {
      throw new Error("Couldn't subscribe right now. Please try again.");
    }
    return { ok: true };
  });