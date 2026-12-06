/**
 * SalesPulse - money and date parsing tests.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  parseMoney,
  formatMoney,
  formatMoneyShort,
  parseDate,
  formatDateLabel,
  weekdayOf,
  percent
} from '../src/format.js';

test('parseMoney reads plain numbers', () => {
  assert.equal(parseMoney('12500'), 1250000);
  assert.equal(parseMoney('12500.50'), 1250050);
  assert.equal(parseMoney(12500.5), 1250050);
});

test('parseMoney strips currency symbols, spaces and commas', () => {
  assert.equal(parseMoney('₦12,500.00'), 1250000);
  assert.equal(parseMoney(' 12 500 '), 1250000);
  assert.equal(parseMoney('12,500,000'), 1250000000);
});

test('parseMoney keeps kobo exact - no float drift', () => {
  assert.equal(parseMoney('0.1') + parseMoney('0.2'), 30);
  assert.equal(parseMoney('0.07'), 7);
  assert.equal(parseMoney('19.99'), 1999);
});

test('parseMoney handles negatives and returns null for junk', () => {
  assert.equal(parseMoney('-500'), -50000);
  assert.equal(parseMoney('(500)'), -50000);
  assert.equal(parseMoney('n/a'), null);
  assert.equal(parseMoney(''), null);
  assert.equal(parseMoney(null), null);
});

test('formatMoney prints naira with two decimals', () => {
  assert.equal(formatMoney(1250000), '₦12,500.00');
  assert.equal(formatMoney(0), '₦0.00');
  assert.equal(formatMoney(-2500), '-₦25.00');
  assert.equal(formatMoney(1250000000), '₦12,500,000.00');
});

test('formatMoneyShort drops the decimals', () => {
  assert.equal(formatMoneyShort(1250000), '₦12,500');
});

test('parseDate accepts YYYY-MM-DD', () => {
  assert.equal(parseDate('2026-12-06'), '2026-12-06');
  assert.equal(parseDate('2026-12-06T09:14:02Z'), '2026-12-06');
});

test('parseDate accepts DD/MM/YYYY', () => {
  assert.equal(parseDate('06/12/2026'), '2026-12-06');
  assert.equal(parseDate('6/12/2026'), '2026-12-06');
  assert.equal(parseDate('06-12-2026'), '2026-12-06');
});

test('parseDate rejects impossible dates', () => {
  assert.equal(parseDate('31/02/2026'), null);
  assert.equal(parseDate('2026-13-01'), null);
  assert.equal(parseDate('not a date'), null);
  assert.equal(parseDate(''), null);
});

test('formatDateLabel and weekdayOf name the day', () => {
  assert.equal(formatDateLabel('2026-12-06'), 'Sun 06 Dec 2026');
  assert.equal(weekdayOf('2026-12-06'), 'Sunday');
  assert.equal(weekdayOf('2026-12-07'), 'Monday');
});

test('percent guards against dividing by zero', () => {
  assert.equal(percent(50, 200), 25);
  assert.equal(percent(50, 0), 0);
});
