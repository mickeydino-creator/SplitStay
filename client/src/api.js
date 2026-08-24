const BASE = '/api';

async function request(path, options = {}) {
  const res = await fetch(`${BASE}${path}`, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error || `Request failed: ${res.status}`);
  }
  if (res.status === 204) return null;
  return res.json();
}

export const api = {
  createHousehold: (name, memberNames) =>
    request('/households', { method: 'POST', body: JSON.stringify({ name, memberNames }) }),
  getHousehold: (id) => request(`/households/${id}`),
  addMember: (householdId, name) =>
    request(`/households/${householdId}/members`, { method: 'POST', body: JSON.stringify({ name }) }),
  listExpenses: (householdId) => request(`/households/${householdId}/expenses`),
  addExpense: (householdId, expense) =>
    request(`/households/${householdId}/expenses`, { method: 'POST', body: JSON.stringify(expense) }),
  deleteExpense: (id) => request(`/expenses/${id}`, { method: 'DELETE' }),
  generateNext: (expenseId) => request(`/expenses/${expenseId}/generate-next`, { method: 'POST' }),
  getBalances: (householdId) => request(`/households/${householdId}/balances`),
  settle: (householdId, payload) =>
    request(`/households/${householdId}/settle`, { method: 'POST', body: JSON.stringify(payload) }),
  listSettlements: (householdId) => request(`/households/${householdId}/settlements`),
};
