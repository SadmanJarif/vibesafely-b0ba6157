# Database

VibeSafely runs on Lovable Cloud (managed Postgres + Supabase Auth). All
schema lives in `supabase/migrations/`.

## Enums

- `app_role` — `user`, `admin`, `superadmin`
- `scan_type` — `starter`, `deep`, `continuous`
- `scan_status` — `pending`, `running`, `complete`, `error`, `cancelled`

## Tables

All tables live in the `public` schema with RLS enabled. Every table has
explicit `GRANT`s to `authenticated` and `service_role`.

### `profiles`

| Column | Type | Notes |
| --- | --- | --- |
| `user_id` | uuid PK → `auth.users.id` | |
| `email` | text | |
| `display_name` | text | |
| `banned` | boolean | default false |
| `created_at`, `updated_at` | timestamptz | |

RLS: a user can `SELECT`/`UPDATE` their own row; admins can do both for any
row.

### `user_roles`

| Column | Type | Notes |
| --- | --- | --- |
| `user_id` | uuid → `auth.users.id` | |
| `role` | `app_role` | |
| | PRIMARY KEY (`user_id`, `role`) | |

Roles are intentionally separated from `profiles` to prevent privilege
escalation via a stolen profile update. All role checks go through the
`has_role(user_id, role)` security-definer function — never a client-side
claim.

### `scans`

| Column | Type | Notes |
| --- | --- | --- |
| `id` | uuid PK | |
| `user_id` | uuid → `auth.users.id` | scan owner |
| `url` | text | target |
| `type` | `scan_type` | |
| `status` | `scan_status` | |
| `results` | jsonb | `{ findings: [...], summary: {...} }` |
| `error` | text | populated on failure |
| `started_at`, `finished_at`, `next_run_at` | timestamptz | |
| `created_at`, `updated_at` | timestamptz | |

RLS: owner can `INSERT`/`SELECT`/`UPDATE` (cancel) own rows; admins can
`SELECT`/`UPDATE` all.

### `plans`

Display-only pricing rows (Starter / Deep / Continuous). Admins can
`UPDATE`; anyone can `SELECT` rows where `active = true`.

### `app_settings`

Non-secret JSON config keyed by `key`. Admin-only. **Never** store API
keys here — those live in Cloud secrets.

## Functions & triggers

- `has_role(uuid, app_role)` — security-definer, used in every RLS policy
  that gates by role.
- `is_admin(uuid)` — convenience wrapper for `admin`/`superadmin`.
- `set_updated_at()` — generic trigger updating `updated_at`.
- `handle_new_user()` — on `auth.users` insert, creates a `profiles` row,
  grants `user`, and additionally grants `admin` + `superadmin` to the
  configured super-admin email.

## Why no FK to `auth.users`?

Supabase manages `auth.users`. We reference it by uuid but don't add cross-
schema foreign keys — the `handle_new_user` trigger keeps `profiles` in
sync, and ON DELETE behaviour is managed by Supabase Auth.