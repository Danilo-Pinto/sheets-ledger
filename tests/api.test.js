'use strict';
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createApp } = require('../src/app');
const { DemoStore } = require('../src/demoStore');
const { validateExpense } = require('../src/validate');
const { SheetsStore, createStore, expenseToRow, rowToExpense } = require('../src/sheetsStore');

let server; let base; let tmp;
before(async () => {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'sheets-ledger-'));
  server = createApp(new DemoStore(path.join(tmp, 'expenses.json'))).listen(0);
  await new Promise((r) => server.once('listening', r));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => { server.close(); fs.rmSync(tmp, { recursive: true, force: true }); });

const call = async (method, url, body) => {
  const res = await fetch(base + url, {
    method,
    headers: { 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: res.status, body: res.status === 204 ? null : await res.json() };
};

test('health reports demo storage', async () => {
  const { status, body } = await call('GET', '/health');
  assert.equal(status, 200);
  assert.deepEqual(body, { status: 'ok', storage: 'demo' });
});

test('full CRUD cycle', async () => {
  const created = await call('POST', '/expenses', { description: 'Groceries', amount: 82.5, category: 'food', date: '2026-12-20' });
  assert.equal(created.status, 201);
  assert.ok(created.body.id);

  const got = await call('GET', `/expenses/${created.body.id}`);
  assert.equal(got.body.description, 'Groceries');

  const patched = await call('PATCH', `/expenses/${created.body.id}`, { amount: 90 });
  assert.equal(patched.body.amount, 90);
  assert.equal(patched.body.description, 'Groceries');

  assert.equal((await call('DELETE', `/expenses/${created.body.id}`)).status, 204);
  assert.equal((await call('GET', `/expenses/${created.body.id}`)).status, 404);
});

test('list filters by category and sums total', async () => {
  await call('POST', '/expenses', { description: 'Bus', amount: 5, category: 'transport', date: '2026-12-19' });
  await call('POST', '/expenses', { description: 'Lunch', amount: 30, category: 'food', date: '2026-12-20' });
  const { body } = await call('GET', '/expenses?category=food');
  assert.equal(body.count, 1);
  assert.equal(body.total, 30);
});

test('validation rejects bad payloads', async () => {
  for (const bad of [{}, { description: 'x' }, { description: 'x', amount: -1 },
    { description: 'x', amount: 1, category: 'nope' }, { description: 'x', amount: 1, date: '20/12/2026' }]) {
    assert.equal((await call('POST', '/expenses', bad)).status, 400, JSON.stringify(bad));
  }
  assert.equal((await call('PATCH', '/expenses/whatever', {})).status, 400);
  assert.equal((await call('GET', '/nope')).status, 404);
});

test('validateExpense defaults category and date', () => {
  const { value } = validateExpense({ description: ' Coffee ', amount: '12.345' });
  assert.equal(value.description, 'Coffee');
  assert.equal(value.amount, 12.35);
  assert.equal(value.category, 'other');
  assert.match(value.date, /^\d{4}-\d{2}-\d{2}$/);
});

test('sheet row mapping round-trips', () => {
  const e = { id: 'a', description: 'Rent', amount: 1200, category: 'housing', date: '2026-12-01', createdAt: 'x' };
  assert.deepEqual(rowToExpense(expenseToRow(e)), e);
});

test('SheetsStore works against a fake Sheets client', async () => {
  const cells = [];
  const fake = { spreadsheets: { values: {
    get: async () => ({ data: { values: cells } }),
    append: async ({ requestBody }) => { cells.push(...requestBody.values); },
    clear: async () => { cells.length = 0; },
    update: async ({ requestBody }) => { cells.push(...requestBody.values); },
  } } };
  const store = new SheetsStore({ sheetId: 'x', client: fake });
  const row = await store.create({ description: 'Rent', amount: 1200, category: 'housing', date: '2026-12-01' });
  assert.equal((await store.list()).length, 1);
  assert.equal((await store.update(row.id, { amount: 1250 })).amount, 1250);
  assert.equal(await store.remove(row.id), true);
  assert.equal((await store.list()).length, 0);
});

test('createStore falls back to demo without credentials', () => {
  assert.equal(createStore({}).mode, 'demo');
  assert.equal(createStore({ GOOGLE_SHEET_ID: 'x', GOOGLE_SERVICE_ACCOUNT_JSON: 'not-json' }).mode, 'demo');
});
