'use strict';
const crypto = require('node:crypto');

/**
 * Google Sheets store. One spreadsheet tab is the "table":
 *   A id | B description | C amount | D category | E date | F createdAt
 * Auth: service account JSON in GOOGLE_SERVICE_ACCOUNT_JSON (raw JSON or
 * base64), spreadsheet id in GOOGLE_SHEET_ID. Share the sheet with the
 * service account e-mail as Editor. See README "Google Sheets setup".
 */
const HEADER = ['id', 'description', 'amount', 'category', 'date', 'createdAt'];

function rowToExpense(cells) {
  const [id, description, amount, category, date, createdAt] = cells;
  return { id, description, amount: Number(amount), category, date, createdAt };
}
function expenseToRow(e) {
  return [e.id, e.description, String(e.amount), e.category, e.date, e.createdAt];
}

class SheetsStore {
  constructor({ sheetId, credentials, tab = process.env.GOOGLE_SHEET_TAB || 'expenses', client } = {}) {
    this.sheetId = sheetId;
    this.tab = tab;
    this.mode = 'sheets';
    this._client = client || null; // injectable for tests
    this._credentials = credentials;
  }

  async #api() {
    if (this._client) return this._client;
    // Required lazily so demo mode never loads googleapis.
    const { google } = require('googleapis');
    const auth = new google.auth.GoogleAuth({
      credentials: this._credentials,
      scopes: ['https://www.googleapis.com/auth/spreadsheets'],
    });
    this._client = google.sheets({ version: 'v4', auth });
    return this._client;
  }

  async #rows() {
    const api = await this.#api();
    const res = await api.spreadsheets.values.get({
      spreadsheetId: this.sheetId,
      range: `${this.tab}!A2:F`,
    });
    return (res.data.values || []).filter((r) => r[0]).map(rowToExpense);
  }

  async #rewrite(rows) {
    const api = await this.#api();
    await api.spreadsheets.values.clear({ spreadsheetId: this.sheetId, range: `${this.tab}!A2:F` });
    if (rows.length) {
      await api.spreadsheets.values.update({
        spreadsheetId: this.sheetId,
        range: `${this.tab}!A2`,
        valueInputOption: 'RAW',
        requestBody: { values: rows.map(expenseToRow) },
      });
    }
  }

  async list() { return this.#rows(); }

  async get(id) { return (await this.#rows()).find((r) => r.id === id) || null; }

  async create(data) {
    const api = await this.#api();
    const row = { id: crypto.randomUUID(), ...data, createdAt: new Date().toISOString() };
    await api.spreadsheets.values.append({
      spreadsheetId: this.sheetId,
      range: `${this.tab}!A:F`,
      valueInputOption: 'RAW',
      requestBody: { values: [expenseToRow(row)] },
    });
    return row;
  }

  async update(id, patch) {
    const rows = await this.#rows();
    const i = rows.findIndex((r) => r.id === id);
    if (i === -1) return null;
    rows[i] = { ...rows[i], ...patch };
    await this.#rewrite(rows);
    return rows[i];
  }

  async remove(id) {
    const rows = await this.#rows();
    const next = rows.filter((r) => r.id !== id);
    if (next.length === rows.length) return false;
    await this.#rewrite(next);
    return true;
  }
}

/** Pick Sheets when credentials exist, demo otherwise. Never throws. */
function createStore(env = process.env) {
  const raw = env.GOOGLE_SERVICE_ACCOUNT_JSON;
  const sheetId = env.GOOGLE_SHEET_ID;
  if (raw && sheetId) {
    try {
      const json = raw.trim().startsWith('{') ? raw : Buffer.from(raw, 'base64').toString('utf8');
      return new SheetsStore({ sheetId, credentials: JSON.parse(json) });
    } catch {
      console.warn('[sheets-ledger] invalid GOOGLE_SERVICE_ACCOUNT_JSON, falling back to demo mode');
    }
  }
  const { DemoStore } = require('./demoStore');
  return new DemoStore(env.DEMO_DATA_FILE);
}

module.exports = { SheetsStore, createStore, HEADER, rowToExpense, expenseToRow };
