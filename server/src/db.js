import pg from 'pg';

const { Pool } = pg;

if (!process.env.DATABASE_URL) {
  throw new Error(
    'DATABASE_URL is not set. Provision a Postgres database (Vercel Postgres, Neon, Supabase, etc.) ' +
      'and set DATABASE_URL in your environment.',
  );
}

export const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.PGSSLMODE === 'disable' ? false : { rejectUnauthorized: false },
});

let schemaReady;

// Runs once per warm process (serverless-friendly): the first query on a
// cold start awaits this; every later query on the same instance reuses it.
export function ensureSchema() {
  if (!schemaReady) {
    schemaReady = pool.query(`
      CREATE TABLE IF NOT EXISTS households (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now()
      );

      CREATE TABLE IF NOT EXISTS members (
        id TEXT PRIMARY KEY,
        household_id TEXT NOT NULL REFERENCES households(id) ON DELETE CASCADE,
        name TEXT NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now()
      );

      CREATE TABLE IF NOT EXISTS expenses (
        id TEXT PRIMARY KEY,
        household_id TEXT NOT NULL REFERENCES households(id) ON DELETE CASCADE,
        description TEXT NOT NULL,
        amount DOUBLE PRECISION NOT NULL,
        category TEXT NOT NULL,
        paid_by TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
        split_among JSONB NOT NULL,
        is_recurring BOOLEAN NOT NULL DEFAULT false,
        recurrence_interval TEXT,
        date DATE NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now()
      );

      CREATE TABLE IF NOT EXISTS settlements (
        id TEXT PRIMARY KEY,
        household_id TEXT NOT NULL REFERENCES households(id) ON DELETE CASCADE,
        from_member TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
        to_member TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
        amount DOUBLE PRECISION NOT NULL,
        instant BOOLEAN NOT NULL DEFAULT false,
        fee DOUBLE PRECISION NOT NULL DEFAULT 0,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now()
      );
    `);
  }
  return schemaReady;
}
