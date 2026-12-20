'use strict';

const CATEGORIES = ['food', 'transport', 'housing', 'health', 'leisure', 'work', 'other'];

/** Validate an expense payload. Returns { value } or { error }. */
function validateExpense(input, { partial = false } = {}) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return { error: 'body must be a JSON object' };
  }
  const value = {};

  if (!partial || input.description !== undefined) {
    if (typeof input.description !== 'string' || !input.description.trim()) {
      return { error: 'description is required and must be a non-empty string' };
    }
    if (input.description.trim().length > 120) return { error: 'description must be at most 120 characters' };
    value.description = input.description.trim();
  }

  if (!partial || input.amount !== undefined) {
    const amount = Number(input.amount);
    if (!Number.isFinite(amount) || amount <= 0) return { error: 'amount must be a positive number' };
    if (amount > 1_000_000) return { error: 'amount must be at most 1000000' };
    value.amount = Math.round(amount * 100) / 100;
  }

  if (!partial || input.category !== undefined) {
    const category = input.category === undefined ? 'other' : String(input.category).toLowerCase();
    if (!CATEGORIES.includes(category)) {
      return { error: `category must be one of: ${CATEGORIES.join(', ')}` };
    }
    value.category = category;
  }

  if (!partial || input.date !== undefined) {
    const date = input.date === undefined ? new Date().toISOString().slice(0, 10) : String(input.date);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(date))) {
      return { error: 'date must be a valid YYYY-MM-DD date' };
    }
    value.date = date;
  }

  if (partial && Object.keys(value).length === 0) {
    return { error: 'provide at least one of: description, amount, category, date' };
  }
  return { value };
}

module.exports = { validateExpense, CATEGORIES };
