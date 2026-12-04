// scripts/migrate.js
// Usage: node scripts/migrate.js
// Loads .env.local, connects to DATABASE_URL, runs all db/migrations/*.sql in order.
const fs = require('fs');
const path = require('path');
const { Pool } = require('pg');
const rootDir = path.join(__dirname, '..');
const envPath = path.join(rootDir, '.env.local');
function loadEnv() {
if (!fs.existsSync(envPath)) return;
const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
for (const line of lines) {
const m = line.match(/^([A-Z_][A-Z0-9_]*)=(.*)$/);
if (!m) continue;
let value = m[2].trim();
if ((value.startsWith('"') && value.endsWith('"')) ||
(value.startsWith("'") && value.endsWith("'"))) {
value = value.slice(1, -1);
}
if (!process.env[m[1]]) process.env[m[1]] = value;
}
}
loadEnv();
const url = process.env.DATABASE_URL;
if (!url) {
console.error('❌ DATABASE_URL not set. Add it to .env.local or export it in the shell.');
process.exit(1);
}
if (url.includes('[SENSITIVE]')) {
console.error('❌ DATABASE_URL in .env.local is [SENSITIVE]. Get the real value from Vercel → Settings → Environment Variables → DATABASE_URL → reveal → copy, then paste into .env.local.');
process.exit(1);
}
const isLocal = /localhost|127\.0\.0\.1/.test(url);
const pool = new Pool({
connectionString: url,
ssl: isLocal ? false : { rejectUnauthorized: false },
});
(async () => {
const dir = path.join(rootDir, 'db', 'migrations');
if (!fs.existsSync(dir)) {
console.error('❌ db/migrations/ not found');
process.exit(1);
}
const files = fs.readdirSync(dir).filter(f => f.endsWith('.sql')).sort();
if (files.length === 0) {
console.log('No .sql files to run.');
await pool.end();
return;
}
for (const f of files) {
const sql = fs.readFileSync(path.join(dir, f), 'utf8');
try {
await pool.query(sql);
console.log('✅', f);
} catch (e) {
console.error('❌', f, '—', e.message);
await pool.end();
process.exit(1);
}
}
const check = await pool.query("SELECT column_name FROM information_schema.columns WHERE table_name='orders' ORDER BY ordinal_position");
console.log('\norders columns:', check.rows.map(r => r.column_name).join(', '));
await pool.end();
})();