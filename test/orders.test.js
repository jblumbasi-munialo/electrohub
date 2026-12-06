// test/orders.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const ordersSrc = fs.readFileSync(path.join(root, 'api', 'orders.js'), 'utf8');
const adminAuthSrc = fs.readFileSync(path.join(root, 'lib', 'admin-auth.js'), 'utf8');
const cartSrc   = fs.readFileSync(path.join(root, 'src', 'js', 'cart.js'), 'utf8');
const appSrc    = fs.readFileSync(path.join(root, 'src', 'js', 'app.js'), 'utf8');
const mpesaSrc  = fs.readFileSync(path.join(root, 'api', 'mpesa-stk.js'), 'utf8');
const migrationSrc = fs.readFileSync(path.join(root, 'db', 'migrations', '002_orders.sql'), 'utf8');
const clientJsDir = path.join(root, 'src', 'js');
const clientJsFiles = fs.readdirSync(clientJsDir).filter(file => file.endsWith('.js'));

test('api/orders.js does not read price from req.body', () => {
assert.ok(
!/req\.body[^\n]*(priceKES|price|totalKES|total)/i.test(ordersSrc),
'orders.js must not read price/total from req.body — recompute from products table'
);
});

test('api/orders.js fetches price from products table', () => {
assert.ok(
/SELECT[^;]*priceKES[^;]*FROM\s+products/i.test(ordersSrc) ||
/RETURNING[^;]*priceKES/i.test(ordersSrc),
'orders.js must select priceKES from products'
);
});

test('api/orders.js derives buyer_id from verified Firebase token', () => {
assert.ok(
/verifyIdToken/.test(ordersSrc),
'orders.js must call firebaseAdmin.auth().verifyIdToken'
);
assert.ok(
!/req\.body[^\n]*buyer_id/i.test(ordersSrc),
'orders.js must not read buyer_id from req.body'
);
});

test('Firebase Admin initialization does not require the admin email allowlist', () => {
const getFirebaseAdmin = adminAuthSrc.match(/function getFirebaseAdmin\(\) \{([\s\S]*?)\n\}/);
const requireAdmin = adminAuthSrc.match(/async function requireAdmin\(req, res\) \{([\s\S]*?)\n\}/);
assert.ok(getFirebaseAdmin, 'admin-auth.js must define getFirebaseAdmin');
assert.ok(requireAdmin, 'admin-auth.js must define requireAdmin');
assert.doesNotMatch(
getFirebaseAdmin[1],
/throw new Error\(['"]ADMIN_EMAILS is not configured/
);
assert.match(
requireAdmin[1],
/if\s*\(!allowedEmails\.length\)/
);
});

test('api/orders.js uses a transaction for order creation', () => {
assert.ok(/BEGIN/.test(ordersSrc) && /COMMIT/.test(ordersSrc) && /ROLLBACK/.test(ordersSrc),
'orders.js must use BEGIN/COMMIT/ROLLBACK');
assert.ok(/pool\.connect\(\)/.test(ordersSrc),
'orders.js must use pool.connect()');
});

test('api/orders.js decrements stock atomically', () => {
assert.ok(
/UPDATE\s+products[^;]*SET\s+stock\s*=\s*stock\s*-/i.test(ordersSrc),
'orders.js must decrement stock via UPDATE products SET stock = stock - $1'
);
assert.ok(
/WHERE[^;]*stock\s*>=\s*\$/i.test(ordersSrc) || /AND\s+stock\s*>=\s*\$/.test(ordersSrc),
'orders.js stock UPDATE must have WHERE stock >= $1'
);
});

test('api/orders.js GET filters by buyer_id', () => {
assert.ok(
/WHERE\s+buyer_id\s*=\s*\$1/i.test(ordersSrc),
'orders.js GET must filter orders by buyer_id = $1'
);
});

test('migration creates orders table with payment columns', () => {
assert.ok(/CREATE TABLE IF NOT EXISTS orders/i.test(migrationSrc), 'migration must create orders');
assert.ok(/mpesa_checkout_request_id/i.test(migrationSrc), 'orders must track mpesa_checkout_request_id');
assert.ok(/payment_status/i.test(migrationSrc), 'orders must have payment_status');
assert.ok(/buyer_id/i.test(migrationSrc), 'orders must have buyer_id');
});

test('cart.js posts to /api/orders instead of writing to Firestore', () => {
assert.ok(
/fetch\(['"`][^'"`]*\/api\/orders/.test(cartSrc),
'cart.js must fetch POST /api/orders'
);
assert.ok(
!/db\.collection\(['"`]orders/.test(cartSrc),
'cart.js must not write to db.collection("orders") directly'
);
});

test('active checkout posts orders to the authenticated API', () => {
const placeOrder = appSrc.match(/async function placeOrder\(customer\) \{([\s\S]*?)\n\}/);
assert.ok(placeOrder, 'app.js must define the active placeOrder handler');
const checkoutHandler = appSrc.match(/\$\('placeOrderBtn'\)\?\.addEventListener\('click', async \(\) => \{([\s\S]*?)\n  \}\);/);
assert.ok(checkoutHandler, 'app.js must wire the Place Order button');
assert.match(
checkoutHandler[1],
/try\s*\{[\s\S]*db\.collection\('users'\)[\s\S]*\}\s*catch\s*\(error\)[\s\S]*await placeOrder\(/,
'a Firestore profile read failure must not prevent API order submission'
);
assert.ok(
/fetch\(['"`]\/api\/orders/.test(placeOrder[1]),
'active placeOrder must POST to /api/orders'
);
assert.ok(
!/db\.collection\(['"`]orders['"`]\)\.add/.test(placeOrder[1]),
'active placeOrder must not write orders directly to Firestore'
);
});

test('client code does not write orders directly to Firestore', () => {
const firestoreWritePatterns = [
/\bdb\.collection\(\s*['"](?:orders|guestOrders)['"]\s*\)(?:\s*\.\s*doc\([^)]*\))?\s*\.\s*(?:add|set|update|delete)\s*\(/,
/\b(?:addDoc|setDoc|updateDoc|deleteDoc)\s*\(\s*(?:collection|doc)\s*\(\s*db\s*,\s*['"](?:orders|guestOrders)['"]/s
];

for (const file of clientJsFiles) {
const source = fs.readFileSync(path.join(clientJsDir, file), 'utf8');
const hasFirestoreWrite = firestoreWritePatterns.some(pattern => pattern.test(source));
assert.ok(!hasFirestoreWrite, `${file} must create orders through POST /api/orders, not Firestore`);
}
});

test('api/mpesa-stk.js does not accept amount from req.body', () => {
assert.ok(
!/req\.body[^\n]*\bamount\b/i.test(mpesaSrc),
'mpesa-stk.js must look up amount from orders table'
);
});