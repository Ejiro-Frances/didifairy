# Supabase keep-alive: design

Date: 2026-12-10

## Why

Supabase pauses Free-plan projects after about a week without database activity.
The store goes quiet for long stretches, so the project keeps pausing, and a
project paused for more than 90 days can't be restored from the dashboard. The
goal is to stop the pausing without giving up anything already built.

## Goals and non-goals

- Goal: the Supabase project sees database activity every day, with no manual
  step and no running cost.
- Goal: a failing keep-alive is visible, not silent.
- Non-goal: replacing Supabase, or changing accounts, orders, admin or storage.
- Anti-goal: a keep-alive that can itself lapse when nobody touches the project.

## Approaches considered

1. **Daily Vercel Cron Job calling `/api/health`, which reads one row (chosen).**
   Keeps everything that exists, costs nothing, and does not depend on anyone
   being active. It only runs on the production deployment.
2. **GitHub Actions scheduled workflow pinging Supabase.** Rejected: this repo is
   public, and GitHub disables scheduled workflows in public repos after 60 days
   without repository activity, which is exactly when the keep-alive is needed.
3. **Frontend only, no backend.** Never expires, but loses accounts, order
   history and tracking, the admin dashboard, stock counts, receipt uploads and
   card payments.
4. **Custom NestJS backend replacing Supabase.** By far the largest build, and it
   only stays awake on paid, always-on hosting.

The owner chose approach 1.

## Design

- `app/api/health/route.ts` reads one `id` from `products` with the existing
  service client. It returns `db: "ok"` on success, `db: "not_configured"` (and
  no database call) when Supabase env vars are missing, and HTTP 503 with
  `db: "error"` when the read fails. Failures are logged and sent to Sentry.
- The route is marked `dynamic = 'force-dynamic'` so it can never be served from
  a cache without reaching the database.
- `vercel.json` schedules the call daily at 05:00 UTC. Vercel's Hobby plan allows
  one run per day per job and may fire it any time within that hour, which is
  well inside the one-week window.
- The route stays public and unauthenticated. It returns no data and costs one
  indexed read, less than loading the home page. (Builder's call.)

## Requirements outside the code

- Production on Vercel must have `NEXT_PUBLIC_SUPABASE_URL` and
  `SUPABASE_SERVICE_ROLE_KEY` set.
- The keep-alive starts only once this code is on the production branch.
- It keeps an awake project awake. A project that is already paused has to be
  restored (or recreated) first.
