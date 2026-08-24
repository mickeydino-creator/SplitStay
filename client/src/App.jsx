import { useState } from 'react';
import HouseholdSetup from './HouseholdSetup';
import Dashboard from './Dashboard';
import './index.css';

const STORAGE_KEY = 'splitstay.householdId';

export default function App() {
  const [householdId, setHouseholdId] = useState(() => localStorage.getItem(STORAGE_KEY));

  const handleCreated = (id) => {
    localStorage.setItem(STORAGE_KEY, id);
    setHouseholdId(id);
  };

  const handleLeave = () => {
    localStorage.removeItem(STORAGE_KEY);
    setHouseholdId(null);
  };

  return (
    <div className="app">
      {householdId ? (
        <Dashboard householdId={householdId} onLeave={handleLeave} />
      ) : (
        <HouseholdSetup onCreated={handleCreated} />
      )}
    </div>
  );
}
