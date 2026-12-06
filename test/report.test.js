/**
 * SalesPulse - report maths and output format tests.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildReport, renderText, renderMarkdown, renderJson, toJsonPayload } from '../src/report.js';

const records = [
  { date: '2026-12-06', product: 'Charger', qty: 2, revenueKobo: 3700000, category: 'Electronics' },
  { date: '2026-12-06', product: 'Speaker', qty: 1, revenueKobo: 4200000, category: 'Electronics' },
  { date: '2026-12-07', product: 'Charger', qty: 1, revenueKobo: 1850000, category: 'Electronics' },
  { date: '2026-12-08', product: 'Rice', qty: 5, revenueKobo: 4900000, category: 'Groceries' }
];

test('totals add up', () => {
  const report = buildReport(records);
  assert.equal(report.totals.revenueKobo, 14650000);
  assert.equal(report.totals.orders, 4);
  assert.equal(report.totals.units, 9);
  assert.equal(report.totals.products, 3);
  assert.equal(report.totals.categories, 2);
  assert.equal(report.totals.averageOrderKobo, 3662500);
});

test('the date range covers the first and last dated row', () => {
  const report = buildReport(records);
  assert.equal(report.range.from, '2026-12-06');
  assert.equal(report.range.to, '2026-12-08');
  assert.equal(report.range.days, 3);
});

test('top products are sorted by revenue and limited by top', () => {
  const report = buildReport(records, { top: 2 });
  assert.equal(report.topProducts.length, 2);
  assert.equal(report.topProducts[0].product, 'Charger');
  assert.equal(report.topProducts[0].revenueKobo, 5550000);
  assert.equal(report.topProducts[0].share, 38);
  assert.equal(report.topProducts[1].product, 'Rice');
});

test('revenue by weekday covers every day of the week', () => {
  const report = buildReport(records);
  assert.equal(report.byWeekday.length, 7);
  const sunday = report.byWeekday.find((d) => d.weekday === 'Sunday');
  const monday = report.byWeekday.find((d) => d.weekday === 'Monday');
  const tuesday = report.byWeekday.find((d) => d.weekday === 'Tuesday');
  assert.equal(sunday.revenueKobo, 7900000);
  assert.equal(monday.revenueKobo, 1850000);
  assert.equal(tuesday.revenueKobo, 4900000);
  assert.equal(monday.share, 13);
});

test('best and worst days are found', () => {
  const report = buildReport(records);
  assert.equal(report.bestDay.date, '2026-12-06');
  assert.equal(report.bestDay.revenueKobo, 7900000);
  assert.equal(report.worstDay.date, '2026-12-07');
  assert.equal(report.worstDay.revenueKobo, 1850000);
});

test('revenue by category is sorted', () => {
  const report = buildReport(records);
  assert.equal(report.byCategory[0].category, 'Electronics');
  assert.equal(report.byCategory[0].revenueKobo, 9750000);
  assert.equal(report.byCategory[1].category, 'Groceries');
});

test('the restock list holds stock items that did not sell', () => {
  const report = buildReport(records, {
    stock: [{ item: 'Charger', stock: 4 }, { item: 'Phone Stand', stock: 17 }, { item: 'Rice', stock: 2 }]
  });
  assert.deepEqual(report.restock, [{ item: 'Phone Stand', stock: 17 }]);
});

test('warnings are counted and sampled', () => {
  const report = buildReport(records, { warnings: ['line 2: no product name', 'line 3: no usable amount'] });
  assert.equal(report.warnings.count, 2);
  assert.equal(report.warnings.sample.length, 2);
});

test('text output contains the headline and the sections', () => {
  const text = renderText(buildReport(records));
  assert.match(text, /SALESPULSE/);
  assert.match(text, /₦146,500\.00/);
  assert.match(text, /TOP PRODUCTS/);
  assert.match(text, /REVENUE BY WEEKDAY/);
  assert.match(text, /BEST DAY/);
});

test('markdown output contains a table and the totals', () => {
  const md = renderMarkdown(buildReport(records));
  assert.match(md, /# Sales report/);
  assert.match(md, /\| Total revenue \| Orders \| Units \|/);
  assert.match(md, /₦146,500\.00/);
  assert.match(md, /## Top products/);
});

test('json output has the documented shape', () => {
  const payload = toJsonPayload(buildReport(records));
  assert.deepEqual(Object.keys(payload).sort(), [
    'bestDay', 'byCategory', 'byWeekday', 'generatedAt', 'range', 'restock', 'topProducts', 'totals', 'warnings', 'worstDay'
  ]);
  assert.equal(payload.totals.revenue, 146500);
  assert.equal(payload.totals.revenueKobo, 14650000);
  assert.equal(payload.topProducts[0].product, 'Charger');
});

test('json output is valid json', () => {
  const parsed = JSON.parse(renderJson(buildReport(records)));
  assert.equal(parsed.totals.orders, 4);
});
