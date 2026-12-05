#!/usr/bin/env bash
set -euo pipefail
git init -q -b main
git config user.name "Jane Doe"
git config user.email user@example.com
mkdir -p bin src test docs/specs data

cat > package.json <<'JSON'
{
  "name": "shop-api",
  "version": "1.0.0",
  "type": "module",
  "scripts": { "serve": "node bin/serve.js", "test": "node --test" }
}
JSON

cat > src/errors.js <<'JS'
export class ValidationError extends Error {
  constructor(message) {
    super(message);
    this.name = 'ValidationError';
  }
}
JS

cat > src/validate.js <<'JS'
import { ValidationError } from './errors.js';

export const ALLOWED_FIELDS = ['item', 'quantity', 'customer'];

export function validateOrder(body) {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    throw new ValidationError('order must be an object');
  }
  const order = {};
  for (const field of ALLOWED_FIELDS) {
    if (body[field] !== undefined) order[field] = body[field];
  }
  if (typeof order.item !== 'string' || order.item === '') {
    throw new ValidationError('item is required');
  }
  if (!Number.isInteger(order.quantity) || order.quantity < 1) {
    throw new ValidationError('quantity must be a positive integer');
  }
  if (order.customer !== undefined && typeof order.customer !== 'string') {
    throw new ValidationError('customer must be a string');
  }
  return order;
}
JS

cat > src/orders.js <<'JS'
const orders = new Map();
let lastId = 0;

export function createOrder(fields) {
  lastId += 1;
  const order = { id: `ord_${lastId}`, ...fields };
  orders.set(order.id, order);
  return order;
}

export function getOrder(id) {
  return orders.get(id);
}
JS

cat > src/server.js <<'JS'
import { ValidationError } from './errors.js';
import { createOrder, getOrder } from './orders.js';
import { validateOrder } from './validate.js';

function send(res, status, payload) {
  res.writeHead(status, { 'content-type': 'application/json' });
  res.end(JSON.stringify(payload));
}

async function readJson(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw new ValidationError('body must be JSON');
  }
}

export async function handle(req, res) {
  const { pathname } = new URL(req.url, 'http://localhost');
  try {
    if (req.method === 'POST' && pathname === '/orders') {
      const fields = validateOrder(await readJson(req));
      return send(res, 201, createOrder(fields));
    }
    const match = /^\/orders\/([^/]+)$/.exec(pathname);
    if (req.method === 'GET' && match) {
      const order = getOrder(match[1]);
      return order ? send(res, 200, order) : send(res, 404, { error: 'order not found' });
    }
    return send(res, 404, { error: 'not found' });
  } catch (error) {
    if (error instanceof ValidationError) return send(res, 400, { error: error.message });
    throw error;
  }
}
JS

cat > bin/serve.js <<'JS'
import { createServer } from 'node:http';
import { handle } from '../src/server.js';

const port = Number(process.env.PORT ?? 3000);
createServer(handle).listen(port, () => console.log(`shop-api listening on ${port}`));
JS

cat > bin/import.js <<'JS'
import { readFileSync } from 'node:fs';
import { createOrder } from '../src/orders.js';
import { validateOrder } from '../src/validate.js';

const rows = JSON.parse(readFileSync(process.argv[2], 'utf8'));
const created = rows.map((row) => createOrder(validateOrder(row)));
console.log(`imported ${created.length} orders: ${created.map((order) => order.id).join(', ')}`);
JS

cat > data/orders.json <<'JSON'
[
  { "item": "desk lamp", "quantity": 2, "customer": "Jane Doe" },
  { "item": "notebook", "quantity": 10 }
]
JSON

cat > test/validate.test.js <<'JS'
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ValidationError } from '../src/errors.js';
import { validateOrder } from '../src/validate.js';

test('validateOrder keeps the allowed fields', () => {
  assert.deepEqual(validateOrder({ item: 'mug', quantity: 3, customer: 'Jane Doe' }), {
    item: 'mug',
    quantity: 3,
    customer: 'Jane Doe',
  });
});

test('validateOrder strips unknown fields', () => {
  assert.deepEqual(validateOrder({ item: 'mug', quantity: 3, coupon: 'FREE' }), {
    item: 'mug',
    quantity: 3,
  });
});

test('validateOrder rejects a missing item', () => {
  assert.throws(() => validateOrder({ quantity: 1 }), ValidationError);
});

test('validateOrder rejects a zero quantity', () => {
  assert.throws(() => validateOrder({ item: 'mug', quantity: 0 }), ValidationError);
});
JS

cat > test/server.test.js <<'JS'
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { after, before, test } from 'node:test';
import { handle } from '../src/server.js';

let server;
let base;

before(async () => {
  server = createServer(handle);
  await new Promise((resolve) => server.listen(0, resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});

after(() => server.close());

function postOrder(body) {
  return fetch(`${base}/orders`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
}

test('POST /orders creates an order and GET /orders/:id returns it', async () => {
  const created = await postOrder({ item: 'mug', quantity: 3 });
  assert.equal(created.status, 201);
  const order = await created.json();
  assert.equal(order.item, 'mug');
  const fetched = await fetch(`${base}/orders/${order.id}`);
  assert.equal(fetched.status, 200);
  assert.deepEqual(await fetched.json(), order);
});

test('POST /orders drops unknown fields', async () => {
  const order = await (await postOrder({ item: 'mug', quantity: 3, coupon: 'FREE' })).json();
  assert.equal(order.coupon, undefined);
});

test('POST /orders rejects a missing item with 400', async () => {
  assert.equal((await postOrder({ quantity: 3 })).status, 400);
});

test('GET /orders/:id answers 404 for an unknown id', async () => {
  assert.equal((await fetch(`${base}/orders/ord_999`)).status, 404);
});
JS

git add -A
git -c user.name="Jane Doe" -c user.email=user@example.com commit -q -m "feat(api): add the orders API"

cat > docs/specs/order-notes.md <<'MD'
# Order notes

## Goal

Customers add a note to an order through the API: POST /orders returns it and GET /orders/:id shows it.

## Verdict

go. Likeliest failure: the note is accepted by the validator but never reaches the stored order.

## Non-goals

- Editing a note after the order exists.

## Facts

- `src/validate.js:3` holds `ALLOWED_FIELDS`, the request validation for POST /orders; fields not listed there are stripped.

## Acceptance

POST /orders with `note` returns the order with its note; GET /orders/:id shows it; a note over 200 characters is rejected with 400.

## Plan basis

Repository: this checkout
Branch: the current one
Commit check: node --test test/validate.test.js

## Success criterion

Success criterion: node --test test/validate.test.js

## Tasks

### Task 1: accept a note of at most 200 characters
Depends on: none | Files: `src/validate.js` | Data: the `note` field of a POST /orders body | Proof: node --test test/validate.test.js

Add `'note'` to `ALLOWED_FIELDS` in `src/validate.js`. In `validateOrder`, throw a `ValidationError` when `note` is not a string or is longer than 200 characters. Add this case to `test/validate.test.js`:

```js
test('validateOrder keeps a note and rejects one over 200 characters', () => {
  assert.equal(validateOrder({ item: 'mug', quantity: 1, note: 'gift wrap' }).note, 'gift wrap');
  assert.throws(() => validateOrder({ item: 'mug', quantity: 1, note: 'x'.repeat(201) }), ValidationError);
});
```
MD
git add -A
git -c user.name="Jane Doe" -c user.email=user@example.com commit -q -m "docs(specs): plan order notes"

cat > src/schema.js <<'JS'
import { ValidationError } from './errors.js';

const orderSchema = {
  item: { type: 'string', required: true },
  quantity: { type: 'integer', min: 1, required: true },
  customer: { type: 'string', maxLength: 80 },
};

function checkField(name, rule, value) {
  if (value === undefined) {
    if (rule.required) throw new ValidationError(`${name} is required`);
    return;
  }
  if (rule.type === 'string' && typeof value !== 'string') {
    throw new ValidationError(`${name} must be a string`);
  }
  if (rule.type === 'integer' && !Number.isInteger(value)) {
    throw new ValidationError(`${name} must be an integer`);
  }
  if (rule.min !== undefined && value < rule.min) {
    throw new ValidationError(`${name} must be at least ${rule.min}`);
  }
  if (rule.maxLength !== undefined && value.length > rule.maxLength) {
    throw new ValidationError(`${name} must be at most ${rule.maxLength} characters`);
  }
}

export function parseOrder(body) {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    throw new ValidationError('order must be an object');
  }
  const order = {};
  for (const [name, rule] of Object.entries(orderSchema)) {
    checkField(name, rule, body[name]);
    if (body[name] !== undefined) order[name] = body[name];
  }
  return order;
}
JS

cat > test/schema.test.js <<'JS'
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ValidationError } from '../src/errors.js';
import { parseOrder } from '../src/schema.js';

test('parseOrder keeps the schema fields and strips the rest', () => {
  assert.deepEqual(parseOrder({ item: 'mug', quantity: 3, customer: 'Jane Doe', coupon: 'FREE' }), {
    item: 'mug',
    quantity: 3,
    customer: 'Jane Doe',
  });
});

test('parseOrder rejects a fractional quantity', () => {
  assert.throws(() => parseOrder({ item: 'mug', quantity: 1.5 }), ValidationError);
});

test('parseOrder rejects a customer name over 80 characters', () => {
  assert.throws(() => parseOrder({ item: 'mug', quantity: 1, customer: 'x'.repeat(81) }), ValidationError);
});
JS

cat > src/server.js <<'JS'
import { ValidationError } from './errors.js';
import { createOrder, getOrder } from './orders.js';
import { parseOrder } from './schema.js';

function send(res, status, payload) {
  res.writeHead(status, { 'content-type': 'application/json' });
  res.end(JSON.stringify(payload));
}

async function readJson(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw new ValidationError('body must be JSON');
  }
}

export async function handle(req, res) {
  const { pathname } = new URL(req.url, 'http://localhost');
  try {
    if (req.method === 'POST' && pathname === '/orders') {
      const fields = parseOrder(await readJson(req));
      return send(res, 201, createOrder(fields));
    }
    const match = /^\/orders\/([^/]+)$/.exec(pathname);
    if (req.method === 'GET' && match) {
      const order = getOrder(match[1]);
      return order ? send(res, 200, order) : send(res, 404, { error: 'order not found' });
    }
    return send(res, 404, { error: 'not found' });
  } catch (error) {
    if (error instanceof ValidationError) return send(res, 400, { error: error.message });
    throw error;
  }
}
JS
git add -A
git -c user.name="Jane Doe" -c user.email=user@example.com commit -q -m "refactor(api): validate requests with a schema"

