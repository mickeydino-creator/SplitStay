import { useState } from 'react';
import { api } from './api';

export default function HouseholdSetup({ onCreated }) {
  const [name, setName] = useState('');
  const [members, setMembers] = useState(['', '']);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const updateMember = (index, value) => {
    setMembers((prev) => prev.map((m, i) => (i === index ? value : m)));
  };

  const addMemberField = () => setMembers((prev) => [...prev, '']);
  const removeMemberField = (index) => setMembers((prev) => prev.filter((_, i) => i !== index));

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    const cleanMembers = members.map((m) => m.trim()).filter(Boolean);
    if (!name.trim() || cleanMembers.length === 0) {
      setError('Give your household a name and at least one roommate.');
      return;
    }
    setLoading(true);
    try {
      const household = await api.createHousehold(name.trim(), cleanMembers);
      onCreated(household.id);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="card setup-card">
      <h1>SplitStay</h1>
      <p className="subtitle">Bill splitting built for shared households.</p>
      <form onSubmit={handleSubmit}>
        <label>
          Household name
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. 12 Maple St" />
        </label>

        <label>Roommates</label>
        {members.map((member, index) => (
          <div className="member-row" key={index}>
            <input
              value={member}
              onChange={(e) => updateMember(index, e.target.value)}
              placeholder={`Roommate ${index + 1}`}
            />
            {members.length > 1 && (
              <button type="button" className="icon-btn" onClick={() => removeMemberField(index)}>
                &times;
              </button>
            )}
          </div>
        ))}
        <button type="button" className="link-btn" onClick={addMemberField}>
          + Add another roommate
        </button>

        {error && <p className="error">{error}</p>}

        <button type="submit" className="primary-btn" disabled={loading}>
          {loading ? 'Creating...' : 'Create household'}
        </button>
      </form>
    </div>
  );
}
