// test/orders.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const ordersSrc = fs.readFileSync(path.join(root, 'api', 'orders.js'), 'utf8');
const cartSrc   = fs.readFileSync(path.join(root, 'src', 'js', 'cart.js'), 'utf8');
const mpesaSrc  = fs.readFileSync(path.join(root, 'api', 'mpesa-stk.js'), 'utf8');
const migrationSrc = fs.readFileSync(path.join(root, 'db', 'migrations', '002_orders.sql'), 'utf8');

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

test('api/mpesa-stk.js does not accept amount from req.body', () => {
assert.ok(
!/req\.body[^\n]*\bamount\b/i.test(mpesaSrc),
'mpesa-stk.js must look up amount from orders table'
);
});