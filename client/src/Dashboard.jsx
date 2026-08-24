import { useCallback, useEffect, useState } from 'react';
import { api } from './api';
import ExpenseForm from './ExpenseForm';
import ExpenseList from './ExpenseList';
import Balances from './Balances';

export default function Dashboard({ householdId, onLeave }) {
  const [household, setHousehold] = useState(null);
  const [expenses, setExpenses] = useState([]);
  const [balances, setBalances] = useState(null);
  const [newMemberName, setNewMemberName] = useState('');
  const [error, setError] = useState('');

  const refresh = useCallback(async () => {
    try {
      const [h, e, b] = await Promise.all([
        api.getHousehold(householdId),
        api.listExpenses(householdId),
        api.getBalances(householdId),
      ]);
      setHousehold(h);
      setExpenses(e);
      setBalances(b);
    } catch (err) {
      setError(err.message);
    }
  }, [householdId]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const handleAddMember = async (e) => {
    e.preventDefault();
    if (!newMemberName.trim()) return;
    await api.addMember(householdId, newMemberName.trim());
    setNewMemberName('');
    refresh();
  };

  if (error) return <p className="error">{error}</p>;
  if (!household) return <p className="muted">Loading household...</p>;

  return (
    <div className="dashboard">
      <header className="dashboard-header">
        <div>
          <h1>{household.name}</h1>
          <p className="muted">Share code: {household.id}</p>
        </div>
        <button className="link-btn" onClick={onLeave}>
          Switch household
        </button>
      </header>

      <div className="card">
        <h2>Roommates</h2>
        <ul className="member-chip-list">
          {household.members.map((m) => (
            <li key={m.id} className="chip">
              {m.name}
            </li>
          ))}
        </ul>
        <form className="inline-form" onSubmit={handleAddMember}>
          <input
            value={newMemberName}
            onChange={(e) => setNewMemberName(e.target.value)}
            placeholder="Add a roommate"
          />
          <button type="submit" className="secondary-btn">
            Add
          </button>
        </form>
      </div>

      <div className="grid">
        <ExpenseForm household={household} onAdded={refresh} />
        <Balances household={household} balances={balances} onSettled={refresh} />
      </div>

      <ExpenseList household={household} expenses={expenses} onChanged={refresh} />
    </div>
  );
}
