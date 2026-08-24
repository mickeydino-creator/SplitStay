import { useState } from 'react';
import { api } from './api';

const CATEGORY_HINTS = {
  rent: 'auto-detected from words like "rent" or "lease"',
  utilities: 'auto-detected from words like "electric", "water", "internet"',
  groceries: 'auto-detected from words like "grocery", "supermarket"',
  other: 'anything else',
};

export default function ExpenseForm({ household, onAdded }) {
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState('');
  const [paidBy, setPaidBy] = useState(household.members[0]?.id || '');
  const [splitAmong, setSplitAmong] = useState(household.members.map((m) => m.id));
  const [category, setCategory] = useState('');
  const [isRecurring, setIsRecurring] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const toggleSplit = (memberId) => {
    setSplitAmong((prev) =>
      prev.includes(memberId) ? prev.filter((id) => id !== memberId) : [...prev, memberId],
    );
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    const parsedAmount = parseFloat(amount);
    if (!description.trim() || !parsedAmount || parsedAmount <= 0 || !paidBy || splitAmong.length === 0) {
      setError('Fill in a description, positive amount, payer, and at least one person to split with.');
      return;
    }
    setLoading(true);
    try {
      await api.addExpense(household.id, {
        description: description.trim(),
        amount: parsedAmount,
        paidBy,
        splitAmong,
        category: category || undefined,
        isRecurring,
        recurrenceInterval: isRecurring ? 'monthly' : null,
      });
      setDescription('');
      setAmount('');
      setCategory('');
      setIsRecurring(false);
      onAdded();
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <form className="card" onSubmit={handleSubmit}>
      <h2>Add an expense</h2>
      <label>
        Description
        <input
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="e.g. August rent, Costco groceries"
        />
      </label>

      <label>
        Amount
        <input
          type="number"
          step="0.01"
          min="0"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          placeholder="0.00"
        />
      </label>

      <label>
        Category (leave blank to auto-categorize)
        <select value={category} onChange={(e) => setCategory(e.target.value)}>
          <option value="">Auto-detect</option>
          {Object.keys(CATEGORY_HINTS).map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      </label>

      <label>
        Paid by
        <select value={paidBy} onChange={(e) => setPaidBy(e.target.value)}>
          {household.members.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name}
            </option>
          ))}
        </select>
      </label>

      <fieldset>
        <legend>Split among</legend>
        {household.members.map((m) => (
          <label key={m.id} className="checkbox-row">
            <input
              type="checkbox"
              checked={splitAmong.includes(m.id)}
              onChange={() => toggleSplit(m.id)}
            />
            {m.name}
          </label>
        ))}
      </fieldset>

      <label className="checkbox-row">
        <input type="checkbox" checked={isRecurring} onChange={(e) => setIsRecurring(e.target.checked)} />
        Recurring monthly (e.g. rent, utilities)
      </label>

      {error && <p className="error">{error}</p>}

      <button type="submit" className="primary-btn" disabled={loading}>
        {loading ? 'Adding...' : 'Add expense'}
      </button>
    </form>
  );
}
