// Computes net balances per member, then simplifies debts into the
// minimum number of transfers using a greedy max-debtor/max-creditor match.

export function computeNetBalances(members, expenses, settlements) {
  const net = Object.fromEntries(members.map((m) => [m.id, 0]));

  for (const expense of expenses) {
    const splitAmong = expense.split_among; // Postgres jsonb column, already an array
    if (splitAmong.length === 0) continue;
    const share = expense.amount / splitAmong.length;

    net[expense.paid_by] = (net[expense.paid_by] || 0) + expense.amount;
    for (const memberId of splitAmong) {
      net[memberId] = (net[memberId] || 0) - share;
    }
  }

  for (const s of settlements) {
    // Paying back reduces what the payer owes and what the receiver is owed.
    net[s.from_member] = (net[s.from_member] || 0) + s.amount;
    net[s.to_member] = (net[s.to_member] || 0) - s.amount;
  }

  for (const id of Object.keys(net)) {
    net[id] = Math.round(net[id] * 100) / 100;
  }

  return net;
}

export function simplifyDebts(net) {
  const creditors = [];
  const debtors = [];

  for (const [id, amount] of Object.entries(net)) {
    if (amount > 0.005) creditors.push({ id, amount });
    else if (amount < -0.005) debtors.push({ id, amount: -amount });
  }

  creditors.sort((a, b) => b.amount - a.amount);
  debtors.sort((a, b) => b.amount - a.amount);

  const transfers = [];
  let i = 0;
  let j = 0;

  while (i < debtors.length && j < creditors.length) {
    const debtor = debtors[i];
    const creditor = creditors[j];
    const amount = Math.min(debtor.amount, creditor.amount);

    if (amount > 0.005) {
      transfers.push({
        from: debtor.id,
        to: creditor.id,
        amount: Math.round(amount * 100) / 100,
      });
    }

    debtor.amount -= amount;
    creditor.amount -= amount;

    if (debtor.amount <= 0.005) i++;
    if (creditor.amount <= 0.005) j++;
  }

  return transfers;
}
