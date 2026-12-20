'use strict';
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

/**
 * Demo store: same interface as the Sheets store, backed by a local
 * JSON file so the API runs with no Google account at all.
 */
class DemoStore {
  constructor(file = process.env.DEMO_DATA_FILE || path.join(__dirname, '..', 'data', 'expenses.json')) {
    this.file = file;
    this.mode = 'demo';
  }

  #read() {
    try {
      return JSON.parse(fs.readFileSync(this.file, 'utf8'));
    } catch {
      return [];
    }
  }

  #write(rows) {
    fs.mkdirSync(path.dirname(this.file), { recursive: true });
    fs.writeFileSync(this.file, JSON.stringify(rows, null, 2));
  }

  async list() { return this.#read(); }

  async get(id) { return this.#read().find((r) => r.id === id) || null; }

  async create(data) {
    const rows = this.#read();
    const row = { id: crypto.randomUUID(), ...data, createdAt: new Date().toISOString() };
    rows.push(row);
    this.#write(rows);
    return row;
  }

  async update(id, patch) {
    const rows = this.#read();
    const i = rows.findIndex((r) => r.id === id);
    if (i === -1) return null;
    rows[i] = { ...rows[i], ...patch };
    this.#write(rows);
    return rows[i];
  }

  async remove(id) {
    const rows = this.#read();
    const next = rows.filter((r) => r.id !== id);
    if (next.length === rows.length) return false;
    this.#write(next);
    return true;
  }
}

module.exports = { DemoStore };
