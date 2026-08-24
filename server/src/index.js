import express from 'express';
import cors from 'cors';
import { nanoid } from 'nanoid';
import { db } from './db.js';
import { autoCategorize } from './categorize.js';
import { computeNetBalances, simplifyDebts } from './balances.js';

const app = express();
app.use(cors());
app.use(express.json());

const INSTANT_TRANSFER_FEE_RATE = 0.015; // 1.5% — the app's monetization lever

// ---------- Households ----------

app.post('/api/households', (req, res) => {
  const { name, memberNames } = req.body;
  if (!name || !Array.isArray(memberNames) || memberNames.length === 0) {
    return res.status(400).json({ error: 'name and memberNames[] are required' });
  }

  const householdId = nanoid();
  db.prepare('INSERT INTO households (id, name) VALUES (?, ?)').run(householdId, name);

  const insertMember = db.prepare('INSERT INTO members (id, household_id, name) VALUES (?, ?, ?)');
  const members = memberNames.map((memberName) => {
    const id = nanoid();
    insertMember.run(id, householdId, memberName);
    return { id, name: memberName };
  });

  res.status(201).json({ id: householdId, name, members });
});

app.get('/api/households/:id', (req, res) => {
  const household = db.prepare('SELECT * FROM households WHERE id = ?').get(req.params.id);
  if (!household) return res.status(404).json({ error: 'Household not found' });

  const members = db.prepare('SELECT * FROM members WHERE household_id = ?').all(household.id);
  res.json({ ...household, members });
});

app.post('/api/households/:id/members', (req, res) => {
  const household = db.prepare('SELECT * FROM households WHERE id = ?').get(req.params.id);
  if (!household) return res.status(404).json({ error: 'Household not found' });

  const { name } = req.body;
  if (!name) return res.status(400).json({ error: 'name is required' });

  const id = nanoid();
  db.prepare('INSERT INTO members (id, household_id, name) VALUES (?, ?, ?)').run(id, household.id, name);
  res.status(201).json({ id, name, household_id: household.id });
});

// ---------- Expenses ----------

app.post('/api/households/:id/expenses', (req, res) => {
  const household = db.prepare('SELECT * FROM households WHERE id = ?').get(req.params.id);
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

  db.prepare(`
    INSERT INTO expenses
      (id, household_id, description, amount, category, paid_by, split_among, is_recurring, recurrence_interval, date)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    household.id,
    description,
    amount,
    resolvedCategory,
    paidBy,
    JSON.stringify(splitAmong),
    isRecurring ? 1 : 0,
    recurrenceInterval,
    date,
  );

  const expense = db.prepare('SELECT * FROM expenses WHERE id = ?').get(id);
  res.status(201).json({ ...expense, split_among: JSON.parse(expense.split_among) });
});

app.get('/api/households/:id/expenses', (req, res) => {
  const expenses = db
    .prepare('SELECT * FROM expenses WHERE household_id = ? ORDER BY date DESC, created_at DESC')
    .all(req.params.id);
  res.json(expenses.map((e) => ({ ...e, split_among: JSON.parse(e.split_among) })));
});

app.delete('/api/expenses/:id', (req, res) => {
  const result = db.prepare('DELETE FROM expenses WHERE id = ?').run(req.params.id);
  if (result.changes === 0) return res.status(404).json({ error: 'Expense not found' });
  res.status(204).end();
});

// Generates the next occurrence of a recurring expense (same description/
// amount/split, dated today). A real deployment would run this on a cron;
// exposed here as an explicit action for the MVP.
app.post('/api/expenses/:id/generate-next', (req, res) => {
  const expense = db.prepare('SELECT * FROM expenses WHERE id = ?').get(req.params.id);
  if (!expense) return res.status(404).json({ error: 'Expense not found' });
  if (!expense.is_recurring) return res.status(400).json({ error: 'Expense is not recurring' });

  const id = nanoid();
  const date = new Date().toISOString().slice(0, 10);

  db.prepare(`
    INSERT INTO expenses
      (id, household_id, description, amount, category, paid_by, split_among, is_recurring, recurrence_interval, date)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    expense.household_id,
    expense.description,
    expense.amount,
    expense.category,
    expense.paid_by,
    expense.split_among,
    1,
    expense.recurrence_interval,
    date,
  );

  const next = db.prepare('SELECT * FROM expenses WHERE id = ?').get(id);
  res.status(201).json({ ...next, split_among: JSON.parse(next.split_among) });
});

// ---------- Balances & settling up ----------

app.get('/api/households/:id/balances', (req, res) => {
  const household = db.prepare('SELECT * FROM households WHERE id = ?').get(req.params.id);
  if (!household) return res.status(404).json({ error: 'Household not found' });

  const members = db.prepare('SELECT * FROM members WHERE household_id = ?').all(household.id);
  const expenses = db.prepare('SELECT * FROM expenses WHERE household_id = ?').all(household.id);
  const settlements = db.prepare('SELECT * FROM settlements WHERE household_id = ?').all(household.id);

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
});

// One-tap settle. instant=true simulates the paid instant-transfer rail
// (fee deducted from the payer); instant=false is the free standard transfer.
app.post('/api/households/:id/settle', (req, res) => {
  const household = db.prepare('SELECT * FROM households WHERE id = ?').get(req.params.id);
  if (!household) return res.status(404).json({ error: 'Household not found' });

  const { from, to, amount, instant = false } = req.body;
  if (!from || !to || !amount) {
    return res.status(400).json({ error: 'from, to, amount are required' });
  }

  const fee = instant ? Math.round(amount * INSTANT_TRANSFER_FEE_RATE * 100) / 100 : 0;
  const id = nanoid();

  db.prepare(`
    INSERT INTO settlements (id, household_id, from_member, to_member, amount, instant, fee)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(id, household.id, from, to, amount, instant ? 1 : 0, fee);

  const settlement = db.prepare('SELECT * FROM settlements WHERE id = ?').get(id);
  res.status(201).json(settlement);
});

app.get('/api/households/:id/settlements', (req, res) => {
  const settlements = db
    .prepare('SELECT * FROM settlements WHERE household_id = ? ORDER BY created_at DESC')
    .all(req.params.id);
  res.json(settlements);
});

app.get('/api/health', (req, res) => res.json({ ok: true }));

const port = process.env.PORT || 4000;
app.listen(port, () => console.log(`SplitStay API listening on :${port}`));
