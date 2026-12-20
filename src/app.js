'use strict';
const express = require('express');
const { validateExpense } = require('./validate');

function createApp(store) {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '64kb' }));

  const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

  app.get('/health', (req, res) => res.json({ status: 'ok', storage: store.mode }));

  app.get('/expenses', wrap(async (req, res) => {
    let rows = await store.list();
    if (req.query.category) rows = rows.filter((r) => r.category === String(req.query.category).toLowerCase());
    if (req.query.from) rows = rows.filter((r) => r.date >= req.query.from);
    if (req.query.to) rows = rows.filter((r) => r.date <= req.query.to);
    rows.sort((a, b) => b.date.localeCompare(a.date));
    const total = Math.round(rows.reduce((s, r) => s + r.amount, 0) * 100) / 100;
    res.json({ count: rows.length, total, expenses: rows });
  }));

  app.get('/expenses/:id', wrap(async (req, res) => {
    const row = await store.get(req.params.id);
    if (!row) return res.status(404).json({ error: 'expense not found' });
    res.json(row);
  }));

  app.post('/expenses', wrap(async (req, res) => {
    const { value, error } = validateExpense(req.body);
    if (error) return res.status(400).json({ error });
    res.status(201).json(await store.create(value));
  }));

  app.patch('/expenses/:id', wrap(async (req, res) => {
    const { value, error } = validateExpense(req.body, { partial: true });
    if (error) return res.status(400).json({ error });
    const row = await store.update(req.params.id, value);
    if (!row) return res.status(404).json({ error: 'expense not found' });
    res.json(row);
  }));

  app.delete('/expenses/:id', wrap(async (req, res) => {
    if (!(await store.remove(req.params.id))) {
      return res.status(404).json({ error: 'expense not found' });
    }
    res.status(204).end();
  }));

  app.use((req, res) => res.status(404).json({ error: 'route not found' }));
  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'invalid JSON body' });
    console.error(err);
    res.status(500).json({ error: 'internal error' });
  });

  return app;
}

module.exports = { createApp };
