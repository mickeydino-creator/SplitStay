# SplitStay

A bill-splitting app built for shared households. Auto-categorizes recurring
rent, utility, and grocery expenses, tracks who owes whom, and settles
balances in one tap.

## Structure

- `server/` — Express + Postgres API (`server/src/app.js` holds the app; `server/src/index.js` runs it standalone for local dev)
- `client/` — React (Vite) frontend
- `api/index.js` — Vercel serverless entrypoint that re-exports the same Express app
- `vercel.json` — builds the client as the static site and routes `/api/*` to the serverless function

## Running locally

You need a Postgres database (a local install, or a free hosted one — see
Deployment below). Copy `.env.example` to `.env` in `server/` and fill in
`DATABASE_URL`, or export it directly.

```bash
# Terminal 1: API
cd server
npm install
DATABASE_URL=postgres://... npm run dev   # http://localhost:4000

# Terminal 2: frontend
cd client
npm install
npm run dev   # http://localhost:5173, proxies /api to the server
```

Tables are created automatically on first request (see `ensureSchema` in
`server/src/db.js`) — no separate migration step.

## How it works

- **Households**: create a household with roommates; each roommate is a member you can add expenses and split against.
- **Auto-categorization**: expense descriptions are matched against keyword lists (rent, utilities, groceries) and tagged automatically; you can override the category manually.
- **Recurring expenses**: mark rent/utilities as monthly recurring; "Generate next month" creates the next occurrence with the same amount and split.
- **Balances**: net balance per roommate is computed from all expenses and past settlements, then simplified into the minimum number of transfers needed to make everyone even.
- **Settling up**: "Mark as paid" records a free settlement. "Pay instantly" simulates an instant-transfer rail with a 1.5% fee — the app's monetization mechanism, since the app itself stays free for users.

## API

See `server/src/app.js` for the full REST API (households, members, expenses, balances, settlements).

## Deploying to Vercel

The whole app (static frontend + API) deploys as a single Vercel project.

1. **Provision Postgres.** Easiest is Vercel's own integration: in your
   Vercel project, go to **Storage → Create Database → Postgres** (Neon-backed).
   Creating it and connecting it to the project automatically sets
   `DATABASE_URL` (and related `POSTGRES_*` vars) as environment variables —
   no manual copying needed. Neon and Supabase's own dashboards work too if
   you'd rather provision outside Vercel; just paste the connection string
   into the project's **Settings → Environment Variables** as `DATABASE_URL`.
2. **Import the repo into Vercel.** Framework preset can stay "Other" — the
   root `vercel.json` already declares the build command
   (`cd client && npm install && npm run build`), output directory
   (`client/dist`), and the rewrite that sends `/api/*` to the serverless
   function at `api/index.js`.
3. **Deploy.** Vercel installs root dependencies (used by `api/index.js`),
   builds the client, and deploys the Express app as a serverless function.
   On its first invocation the function creates the database tables if they
   don't exist yet.

If you previously imported this repo with no root directory override and no
`vercel.json`, redeploy — the config now present in the repo fixes the 404
that setup produced (there was no root `package.json` or build config for
Vercel to build against).
