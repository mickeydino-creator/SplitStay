# SplitStay

A bill-splitting app built for shared households. Auto-categorizes recurring
rent, utility, and grocery expenses, tracks who owes whom, and settles
balances in one tap.

## Structure

- `server/` — Express + SQLite API
- `client/` — React (Vite) frontend

## Running locally

```bash
# Terminal 1: API
cd server
npm install
npm run dev   # http://localhost:4000

# Terminal 2: frontend
cd client
npm install
npm run dev   # http://localhost:5173, proxies /api to the server
```

## How it works

- **Households**: create a household with roommates; each roommate is a member you can add expenses and split against.
- **Auto-categorization**: expense descriptions are matched against keyword lists (rent, utilities, groceries) and tagged automatically; you can override the category manually.
- **Recurring expenses**: mark rent/utilities as monthly recurring; "Generate next month" creates the next occurrence with the same amount and split.
- **Balances**: net balance per roommate is computed from all expenses and past settlements, then simplified into the minimum number of transfers needed to make everyone even.
- **Settling up**: "Mark as paid" records a free settlement. "Pay instantly" simulates an instant-transfer rail with a 1.5% fee — the app's monetization mechanism, since the app itself stays free for users.

## API

See `server/src/index.js` for the full REST API (households, members, expenses, balances, settlements).
