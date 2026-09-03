import express from 'express';
import cors from 'cors';
import { nanoid } from 'nanoid';
import { pool, ensureSchema } from './db.js';
import { autoCategorize } from './categorize.js';
import { computeNetBalances, simplifyDebts } from './balances.js';

export const app = express();
app.use(cors());
app.use(express.json());

const INSTANT_TRANSFER_FEE_RATE = 0.015; // 1.5% — the app's monetization lever

// Cold-start-safe schema init: awaited once per warm serverless instance.
app.use(async (req, res, next) => {
  try {
    await ensureSchema();
    next();
  } catch (err) {
    next(err);
  }
});

const asyncHandler = (fn) => (req, res, next) => fn(req, res, next).catch(next);

function mapExpense(row) {
  return { ...row, split_among: row.split_among };
}

// ---------- Households ----------

app.post(
  '/api/households',
  asyncHandler(async (req, res) => {
    const { name, memberNames } = req.body;
    if (!name || !Array.isArray(memberNames) || memberNames.length === 0) {
      return res.status(400).json({ error: 'name and memberNames[] are required' });
    }

    const householdId = nanoid();
    await pool.query('INSERT INTO households (id, name) VALUES ($1, $2)', [householdId, name]);

    const members = [];
    for (const memberName of memberNames) {
      const id = nanoid();
      await pool.query('INSERT INTO members (id, household_id, name) VALUES ($1, $2, $3)', [
        id,
        householdId,
        memberName,
      ]);
      members.push({ id, name: memberName });
    }

    res.status(201).json({ id: householdId, name, members });
  }),
);

app.get(
  '/api/households/:id',
  asyncHandler(async (req, res) => {
    const { rows } = await pool.query('SELECT * FROM households WHERE id = $1', [req.params.id]);
    const household = rows[0];
    if (!household) return res.status(404).json({ error: 'Household not found' });

    const members = (
      await pool.query('SELECT * FROM members WHERE household_id = $1', [household.id])
    ).rows;
    res.json({ ...household, members });
  }),
);

app.post(
  '/api/households/:id/members',
  asyncHandler(async (req, res) => {
    const { rows } = await pool.query('SELECT * FROM households WHERE id = $1', [req.params.id]);
    const household = rows[0];
    if (!household) return res.status(404).json({ error: 'Household not found' });

    const { name } = req.body;
    if (!name) return res.status(400).json({ error: 'name is required' });

    const id = nanoid();
    await pool.query('INSERT INTO members (id, household_id, name) VALUES ($1, $2, $3)', [
      id,
      household.id,
      name,
    ]);
    res.status(201).json({ id, name, household_id: household.id });
  }),
);

// ---------- Expenses ----------

app.post(
  '/api/households/:id/expenses',
  asyncHandler(async (req, res) => {
    const { rows: householdRows } = await pool.query('SELECT * FROM households WHERE id = $1', [
      req.params.id,
    ]);
    const household = householdRows[0];
    if (!household) return res.status(404).json({ error: 'Household not found' });

    const {
      description,
      amount,
      paidBy,
      splitAmong,
      category,
      isRecurring = false,
      recurrenceInterval = null,
      date = new Date().toISOString().slice(0, 10),
    } = req.body;

    if (!description || !amount || !paidBy || !Array.isArray(splitAmong) || splitAmong.length === 0) {
      return res.status(400).json({ error: 'description, amount, paidBy, splitAmong[] are required' });
    }

    const resolvedCategory = category || autoCategorize(description);
    const id = nanoid();

    const { rows } = await pool.query(
      `INSERT INTO expenses
        (id, household_id, description, amount, category, paid_by, split_among, is_recurring, recurrence_interval, date)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
       RETURNING *`,
      [
        id,
        household.id,
        description,
        amount,
        resolvedCategory,
        paidBy,
        JSON.stringify(splitAmong),
        Boolean(isRecurring),
        recurrenceInterval,
        date,
      ],
    );

    res.status(201).json(mapExpense(rows[0]));
  }),
);

app.get(
  '/api/households/:id/expenses',
  asyncHandler(async (req, res) => {
    const { rows } = await pool.query(
      'SELECT * FROM expenses WHERE household_id = $1 ORDER BY date DESC, created_at DESC',
      [req.params.id],
    );
    res.json(rows.map(mapExpense));
  }),
);

app.delete(
  '/api/expenses/:id',
  asyncHandler(async (req, res) => {
    const { rowCount } = await pool.query('DELETE FROM expenses WHERE id = $1', [req.params.id]);
    if (rowCount === 0) return res.status(404).json({ error: 'Expense not found' });
    res.status(204).end();
  }),
);

// Generates the next occurrence of a recurring expense (same description/
// amount/split, dated today). A real deployment would run this on a cron;
// exposed here as an explicit action for the MVP.
app.post(
  '/api/expenses/:id/generate-next',
  asyncHandler(async (req, res) => {
    const { rows: existingRows } = await pool.query('SELECT * FROM expenses WHERE id = $1', [
      req.params.id,
    ]);
    const expense = existingRows[0];
    if (!expense) return res.status(404).json({ error: 'Expense not found' });
    if (!expense.is_recurring) return res.status(400).json({ error: 'Expense is not recurring' });

    const id = nanoid();
    const date = new Date().toISOString().slice(0, 10);

    const { rows } = await pool.query(
      `INSERT INTO expenses
        (id, household_id, description, amount, category, paid_by, split_among, is_recurring, recurrence_interval, date)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
       RETURNING *`,
      [
        id,
        expense.household_id,
        expense.description,
        expense.amount,
        expense.category,
        expense.paid_by,
        JSON.stringify(expense.split_among),
        true,
        expense.recurrence_interval,
        date,
      ],
    );

    res.status(201).json(mapExpense(rows[0]));
  }),
);

// ---------- Balances & settling up ----------

app.get(
  '/api/households/:id/balances',
  asyncHandler(async (req, res) => {
    const { rows: householdRows } = await pool.query('SELECT * FROM households WHERE id = $1', [
      req.params.id,
    ]);
    const household = householdRows[0];
    if (!household) return res.status(404).json({ error: 'Household not found' });

    const members = (
      await pool.query('SELECT * FROM members WHERE household_id = $1', [household.id])
    ).rows;
    const expenses = (
      await pool.query('SELECT * FROM expenses WHERE household_id = $1', [household.id])
    ).rows;
    const settlements = (
      await pool.query('SELECT * FROM settlements WHERE household_id = $1', [household.id])
    ).rows;

    const net = computeNetBalances(members, expenses, settlements);
    const transfers = simplifyDebts(net);

    const nameById = Object.fromEntries(members.map((m) => [m.id, m.name]));
    res.json({
      net: members.map((m) => ({ memberId: m.id, name: m.name, balance: net[m.id] || 0 })),
      transfers: transfers.map((t) => ({
        ...t,
        fromName: nameById[t.from],
        toName: nameById[t.to],
      })),
    });
  }),
);

// One-tap settle. instant=true simulates the paid instant-transfer rail
// (fee deducted from the payer); instant=false is the free standard transfer.
app.post(
  '/api/households/:id/settle',
  asyncHandler(async (req, res) => {
    const { rows: householdRows } = await pool.query('SELECT * FROM households WHERE id = $1', [
      req.params.id,
    ]);
    const household = householdRows[0];
    if (!household) return res.status(404).json({ error: 'Household not found' });

    const { from, to, amount, instant = false } = req.body;
    if (!from || !to || !amount) {
      return res.status(400).json({ error: 'from, to, amount are required' });
    }

    const fee = instant ? Math.round(amount * INSTANT_TRANSFER_FEE_RATE * 100) / 100 : 0;
    const id = nanoid();

    const { rows } = await pool.query(
      `INSERT INTO settlements (id, household_id, from_member, to_member, amount, instant, fee)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING *`,
      [id, household.id, from, to, amount, Boolean(instant), fee],
    );

    res.status(201).json(rows[0]);
  }),
);

app.get(
  '/api/households/:id/settlements',
  asyncHandler(async (req, res) => {
    const { rows } = await pool.query(
      'SELECT * FROM settlements WHERE household_id = $1 ORDER BY created_at DESC',
      [req.params.id],
    );
    res.json(rows);
  }),
);

app.get('/api/health', (req, res) => res.json({ ok: true }));

// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: 'Internal server error' });
});
