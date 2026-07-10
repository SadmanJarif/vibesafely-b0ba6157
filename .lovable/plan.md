## What you're asking for

You want two sections from the "Vibe IdeaPilot" reference brought over to VibeSafely, rewritten for a security-scanner product, kept in **our** color palette (not the reference's blue/purple/mint), and fully responsive. Plus something similar on the dashboard "with options to add people". I want to lock the scope before writing code so nothing here breaks.

## What the reference actually contains (the two blocks you quoted)

1. **Newsletter signup card** — "Founder dispatches / One sharp email a week. Zero fluff." + email input + "Subscribe" + "No spam. We hate it too." (renders `NewsletterSignup.tsx`, calls a server function `subscribeToNewsletter`, stores emails).
2. **Final CTA + stat strip** — "Stop planning. Start shipping." headline, one big button, and a 4-column stat row (`12× / 83% / 6 / ∞`).

## Plan for VibeSafely

### 1. Newsletter section on the landing page
- New component `src/components/NewsletterCTA.tsx`, mounted at the bottom of `LandingBelowFold.tsx` above the existing final CTA/FAQ area.
- Copy re-written for security tone:
  - Eyebrow: `// dispatch · weekly`
  - Headline: **"One scan report a week. Zero noise."**
  - Sub: "New attack patterns, RLS gotchas, and copy-paste fix prompts — straight to your inbox."
  - Fine print: "No spam. Unsubscribe in one click."
- Styling stays inside our existing tokens — `border-border`, `bg-card/40`, `text-primary`, `font-mono`, `font-display`. No new hexes, no purple/mint gradients. The reference's colored radial glow is replaced with our existing `grid-bg` + a single primary-tinted blur so it feels like the hero.
- **Backend for the email capture:** two options — I'd rather ask than assume:

  a. **Store in DB.** Add a `newsletter_subscribers` table (id, email unique, source, created_at) with RLS + a `TO anon` `INSERT` policy (no `SELECT`), plus a `createServerFn` `subscribeToNewsletter`.

  b. **UI-only for now.** Wire the form to a stub that just shows the success state; hook it up to a real store later.

### 2. Final CTA + stats strip
- Rewrite of the "Stop planning. Start shipping." block, dropped in `LandingBelowFold.tsx` just before the footer link block in `index.tsx`.
- Copy:
  - Headline: **"Stop guessing. Start shipping safe."**
  - Sub: "Run your first scan in under 2 minutes. No install. No card. Just receipts."
  - Button: `run free scan →` linking to `/auth?mode=signup` (same as hero).
- Stat strip below (4 columns, our monospace/border-grid look, not neon):
  - `12,840+` — scans run
  - `1,732` — secrets recovered
  - `488` — open tables found
  - `94s` — median scan time
  - (These already exist as the stats strip near the top; the new one at the bottom would repeat them, which is redundant.) → Better plan: instead of duplicating, I'll build **one new stat set** framed for outcomes, e.g. `12×` faster fix loop, `<2 min` first finding, `0` install steps, `100%` external-view. Locks with the "receipts" tone we already use.

### 3. Responsiveness rules I'll apply
- Grid: `grid-cols-1 md:grid-cols-2` for the newsletter (headline left, form right), stacks on mobile.
- Stat strip: `grid-cols-2 md:grid-cols-4` with `gap-px` border-grid pattern already used in the top stats strip, so mobile shows 2×2, desktop shows 4-across.
- Form: input + button are `flex-col sm:flex-row`, both full-width on mobile.
- All copy uses our display + mono stack — no new fonts.

### 4. Dashboard "add people" — needs clarification
The reference dashboard folder only contains a `DailyFocus.tsx` widget; there's no team/invite UI in it. Your line "different options to add people and different things" doesn't match anything in the reference I can copy structurally. Before I touch the dashboard I need to know which of these you mean:

- **A. Team members / invite collaborators** to a scan or workspace (new feature: invites table, email invite flow, per-scan viewer role).
- **B. Multiple targets** — "add a new site to scan" quick action prominently on the dashboard.
- **C. Purely visual polish** — restyle the dashboard cards to look more like the reference's glass/panel cards, no new feature.

Once you pick, I'll come back with the dashboard sub-plan. I won't build blindly.

### 5. What I will NOT change
- No color tokens edited in `src/styles.css`.
- No changes to auth, RLS, admin, or scan logic.
- No new fonts, no new dependencies (unless you pick 1a — then just a migration + one server fn, no npm add).

## Files touched (landing scope only, awaiting your dashboard answer)

```
src/components/NewsletterCTA.tsx        (new)
src/components/FinalCTAStats.tsx        (new)
src/components/LandingBelowFold.tsx     (mount the two new sections)
src/lib/newsletter.functions.ts         (only if option 1a)
supabase/migrations/<ts>_newsletter.sql (only if option 1a)
```

## Two decisions I need from you

1. **Newsletter storage:** 1a (real DB + server fn) or 1b (UI-only for now)?
2. **Dashboard scope:** A (team invites), B (add-target quick action), or C (visual polish only)?

Once you answer, I'll build in one pass.