// Database connection.
// In production (Render), DATABASE_URL is the Neon Postgres connection string.
// Locally, if DATABASE_URL is not set, we use an in-memory Postgres (pg-mem)
// so the app runs with zero setup. In-memory data is lost on restart.

const SCHEMA = `
  CREATE TABLE IF NOT EXISTS feedback (
    id         SERIAL PRIMARY KEY,
    name       VARCHAR(50),
    rating     INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
    comment    VARCHAR(500),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  );
  ALTER TABLE feedback ADD COLUMN IF NOT EXISTS phone VARCHAR(20);
  ALTER TABLE feedback ADD COLUMN IF NOT EXISTS photo TEXT; -- base64 image data
  ALTER TABLE feedback ADD COLUMN IF NOT EXISTS photo_type VARCHAR(30);

  -- One row (id = 1): the admin password (code_* columns are left over from email codes, unused).
  CREATE TABLE IF NOT EXISTS admin_auth (
    id            INTEGER PRIMARY KEY,
    password_hash TEXT,
    code_hash     TEXT,
    code_expires  BIGINT,
    code_attempts INTEGER NOT NULL DEFAULT 0,
    code_sent_at  BIGINT
  );
  -- Fingerprint of ADMIN_CODE when the password was saved; a different ADMIN_CODE resets it.
  ALTER TABLE admin_auth ADD COLUMN IF NOT EXISTS admin_code_fp TEXT;
`;

// A connection string pasted into a hosting dashboard often picks up a leading
// space, a line break where the text wrapped, quotes, or a "DATABASE_URL=" prefix.
// Any of those makes pg read it as a relative URL (host "base"), so keep only
// the postgres:// URL itself.
function cleanDatabaseUrl(raw) {
  if (!raw) return '';
  const compact = raw.replace(/\s+/g, '');
  const match = compact.match(/postgres(?:ql)?:\/\/[^'"]+/);
  return match ? match[0] : compact;
}

function createPool() {
  const databaseUrl = cleanDatabaseUrl(process.env.DATABASE_URL);
  if (databaseUrl) {
    const { Pool } = require('pg');
    // Localhost and Railway's private network (*.railway.internal) don't use SSL;
    // hosted Postgres (Neon, Render, Railway's TCP proxy) does.
    const noSsl = /localhost|127\.0\.0\.1|\.railway\.internal/.test(databaseUrl);
    return new Pool({
      connectionString: databaseUrl,
      ssl: noSsl ? false : { rejectUnauthorized: false },
    });
  }

  // On a host, never fall back to the in-memory database: feedback would be lost on every restart.
  if (process.env.RENDER || process.env.RAILWAY_ENVIRONMENT) {
    throw new Error('DATABASE_URL is missing. Add it to the service environment (the Neon connection string).');
  }

  console.warn('DATABASE_URL not set: using in-memory database (data resets on restart).');
  const { newDb } = require('pg-mem');
  const { Pool } = newDb().adapters.createPg();
  return new Pool();
}

const pool = createPool();

async function init() {
  await pool.query(SCHEMA);
}

module.exports = { pool, init };
