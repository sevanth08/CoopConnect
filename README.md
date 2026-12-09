# CoopConnect — P73 Cooperative Gig Services Platform

A React + TypeScript + Vite app for the P73 cooperative-owned household and community services platform. Google OAuth uses Supabase Auth. The customer, worker and admin workspaces load from the authenticated member's database role.

## Run locally

Requirements: Node.js 22+ and npm.

1. Copy `.env.example` to `.env.local` and add your Supabase Project URL and publishable key.
2. Run `npm install`.
3. Run `npm run dev` and open the local URL printed by Vite.

## Required one-time Supabase setup

1. Supabase Dashboard → SQL Editor → New query.
2. Run the complete SQL file `supabase/migrations/202612090001_coopconnect.sql`.
3. Authentication → Providers → Google: enable Google and configure the Google Client ID and Client Secret.
4. Authentication → URL Configuration: set Site URL to your Vercel domain and allow the Vercel URL plus the local Vite URL (usually `http://localhost:5173/**`).
5. Google Cloud OAuth Client: add the Vercel and localhost origins under Authorized JavaScript origins. Keep the Supabase `/auth/v1/callback` under Authorized redirect URIs.
6. Vercel Project → Environment Variables: set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`, then redeploy.

## Separate role portals and access

- `/login/customer` — customer sign-in.
- `/login/worker` — cooperative worker sign-in.
- `/login/admin` — cooperative admin sign-in.
- `/` — workspace chooser.

All portals use Google OAuth. Selecting a portal does not grant permissions: the role is checked from `profiles.role` in Supabase. New Google users are created as customers by the database trigger.

To appoint the first admin: sign in once with the intended Google account, then use the commented admin promotion statement at the bottom of the migration, replacing the sample email with that exact account.

To onboard a worker: the worker signs in once, then the admin runs the commented worker promotion and `worker_profiles` insert at the bottom of the migration with the actual worker email, categories and skills.

## Implemented

- Google sign-in, session persistence, sign-out and database-backed profiles.
- Separate role entry URLs and database-verified customer/worker/admin workspaces.
- Profile editing and live display of the signed-in name, avatar and email.
- Persistent customer bookings, history and permitted cancellation.
- Verified worker directory, search/category filters and worker booking requests.
- Admin workforce directory, search and worker verification.
- Admin assignment to verified worker profiles.
- Worker accept → start work → complete workflow, with server-side role/status checks.
- Completion creates accounting records using the P73 example split: 75% worker, 10% welfare, 15% operations.
- Booking-derived demand summaries and payment CSV export.

## Boundaries

- Payment splits are accounting allocations only. No payment gateway or bank transfer is connected.
- GPS matching, predictive AI, live notifications, insurer integration and ESP32 communication are not connected. The SOS control is clearly labelled as a local demo.
- Real service operations still need worker identity/certificate checks, privacy/security review, backups, monitoring and a proper admin onboarding process.

## Environment variables

`.env.local` is local-only and ignored by Git. Add the same variables in Vercel Environment Variables for deployed builds. Only the Supabase publishable key belongs in browser code; never put a service-role key or Google Client Secret in a `VITE_...` variable.
