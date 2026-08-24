import { useState } from 'react';
import { api } from './api';

export default function Balances({ household, balances, onSettled }) {
  const [settlingKey, setSettlingKey] = useState(null);

  if (!balances) return null;

  const { net, transfers } = balances;
  const allSettled = transfers.length === 0;

  const handleSettle = async (transfer, instant) => {
    const key = `${transfer.from}-${transfer.to}-${instant}`;
    setSettlingKey(key);
    try {
      await api.settle(household.id, {
        from: transfer.from,
        to: transfer.to,
        amount: transfer.amount,
        instant,
      });
      onSettled();
    } finally {
      setSettlingKey(null);
    }
  };

  return (
    <div className="card">
      <h2>Balances</h2>
      <ul className="net-list">
        {net.map((n) => (
          <li key={n.memberId} className={n.balance >= 0 ? 'positive' : 'negative'}>
            <span>{n.name}</span>
            <span>
              {n.balance >= 0
                ? `is owed $${n.balance.toFixed(2)}`
                : `owes $${Math.abs(n.balance).toFixed(2)}`}
            </span>
          </li>
        ))}
      </ul>

      <h3>Settle up</h3>
      {allSettled ? (
        <p className="muted">Everyone's square. 🎉</p>
      ) : (
        <ul className="transfer-list">
          {transfers.map((t) => (
            <li key={`${t.from}-${t.to}`} className="transfer-item">
              <span>
                <strong>{t.fromName}</strong> owes <strong>{t.toName}</strong> ${t.amount.toFixed(2)}
              </span>
              <div className="transfer-actions">
                <button
                  className="secondary-btn"
                  disabled={settlingKey !== null}
                  onClick={() => handleSettle(t, false)}
                >
                  {settlingKey === `${t.from}-${t.to}-false` ? 'Settling...' : 'Mark as paid (free)'}
                </button>
                <button
                  className="primary-btn"
                  disabled={settlingKey !== null}
                  onClick={() => handleSettle(t, true)}
                  title="Instant transfer, 1.5% fee"
                >
                  {settlingKey === `${t.from}-${t.to}-true`
                    ? 'Sending...'
                    : `Pay instantly (+$${(t.amount * 0.015).toFixed(2)} fee)`}
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
