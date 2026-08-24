import { api } from './api';

const CATEGORY_EMOJI = {
  rent: '🏠',
  utilities: '💡',
  groceries: '🛒',
  other: '🧾',
};

export default function ExpenseList({ household, expenses, onChanged }) {
  const nameById = Object.fromEntries(household.members.map((m) => [m.id, m.name]));

  const handleDelete = async (id) => {
    await api.deleteExpense(id);
    onChanged();
  };

  const handleGenerateNext = async (id) => {
    await api.generateNext(id);
    onChanged();
  };

  if (expenses.length === 0) {
    return (
      <div className="card">
        <h2>Expenses</h2>
        <p className="muted">No expenses yet. Add your first one above.</p>
      </div>
    );
  }

  return (
    <div className="card">
      <h2>Expenses</h2>
      <ul className="expense-list">
        {expenses.map((expense) => (
          <li key={expense.id} className="expense-item">
            <div className="expense-main">
              <span className="expense-emoji">{CATEGORY_EMOJI[expense.category] || '🧾'}</span>
              <div>
                <div className="expense-desc">
                  {expense.description}
                  {expense.is_recurring ? <span className="badge">recurring</span> : null}
                </div>
                <div className="muted small">
                  {expense.category} · paid by {nameById[expense.paid_by] || 'unknown'} · split{' '}
                  {expense.split_among.length} ways · {expense.date}
                </div>
              </div>
            </div>
            <div className="expense-actions">
              <span className="amount">${expense.amount.toFixed(2)}</span>
              {expense.is_recurring ? (
                <button className="link-btn" onClick={() => handleGenerateNext(expense.id)}>
                  Generate next month
                </button>
              ) : null}
              <button className="icon-btn" onClick={() => handleDelete(expense.id)} title="Delete">
                &times;
              </button>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
