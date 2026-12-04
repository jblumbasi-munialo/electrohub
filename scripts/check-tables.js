const { Pool } = require('pg');
require('fs').readFileSync('.env.local', 'utf8').split(/\r?\n/).forEach(l => {
  const m = l.match(/^DATABASE_URL=(.*)$/);
  if (m) process.env.DATABASE_URL = m[1].trim();
});
const p = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false }
});
p.query("SELECT table_name FROM information_schema.tables WHERE table_schema='public'")
  .then(r => {
    console.log('Tables:', r.rows.map(x => x.table_name));
    return p.end();
  })
  .catch(e => {
    console.error('Error:', e.message);
    process.exit(1);
  });
