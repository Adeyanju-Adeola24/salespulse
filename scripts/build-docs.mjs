#!/usr/bin/env node
/**
 * Regenerates the report section inside docs/index.html and writes
 * docs/report.json.
 *
 *   node scripts/build-docs.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readCsvFile, mapRows, mapStockRows } from '../src/csv.js';
import { buildReport, toJsonPayload } from '../src/report.js';
import { formatMoney, formatMoneyShort, formatDateLabel } from '../src/format.js';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const DOCS = path.join(ROOT, 'docs');
const INDEX = path.join(DOCS, 'index.html');

const esc = (value) =>
  String(value ?? '')
    .replace(/&/g, '&#38;')
    .replace(/</g, '&#60;')
    .replace(/>/g, '&#62;')
    .replace(/"/g, '&#34;');

const sales = mapRows(readCsvFile(path.join(ROOT, 'sample-data', 'sales-sample.csv')));
const stock = mapStockRows(readCsvFile(path.join(ROOT, 'sample-data', 'stock-sample.csv')));
const report = buildReport(sales.records, { top: 5, stock, warnings: sales.warnings });
const payload = toJsonPayload(report);

function barRows(entries, labelKey, valueKey, max) {
  return entries
    .filter((entry) => entry[valueKey] > 0)
    .map((entry) => {
      const pct = max ? Math.round((entry[valueKey] / max) * 100) : 0;
      return [
        '<div class="bar-row">',
        '<span class="name">' + esc(entry[labelKey]) + '</span>',
        '<span class="amount">' + esc(formatMoneyShort(entry[valueKey])) + ' · ' + entry.share + '%</span>',
        '<span class="bar-track"><span class="bar-fill" style="width:' + pct + '%"></span></span>',
        '</div>'
      ].join('');
    })
    .join('\n');
}

const t = report.totals;
const topMax = Math.max(...report.topProducts.map((p) => p.revenueKobo), 1);
const weekMax = Math.max(...report.byWeekday.map((d) => d.revenueKobo), 1);

const html = [
  '<div class="report">',
  '<div class="stats">',
  '<div class="stat"><div class="label">Revenue</div><div class="value green">' + esc(formatMoney(t.revenueKobo)) + '</div></div>',
  '<div class="stat"><div class="label">Orders</div><div class="value">' + t.orders + '</div></div>',
  '<div class="stat"><div class="label">Units</div><div class="value">' + t.units + '</div></div>',
  '<div class="stat"><div class="label">Avg order</div><div class="value">' + esc(formatMoney(t.averageOrderKobo)) + '</div></div>',
  '<div class="stat"><div class="label">Products</div><div class="value">' + t.products + '</div></div>',
  '<div class="stat"><div class="label">Days covered</div><div class="value">' + (report.range ? report.range.days : 0) + '</div></div>',
  '</div>',

  report.range
    ? '<p class="note">' + esc(formatDateLabel(report.range.from)) + ' → ' + esc(formatDateLabel(report.range.to)) + '</p>'
    : '',

  '<p class="sub">Top products by revenue</p>',
  '<div class="bars">',
  barRows(report.topProducts, 'product', 'revenueKobo', topMax),
  '</div>',

  '<p class="sub">Revenue by weekday</p>',
  '<div class="bars">',
  barRows(report.byWeekday, 'weekday', 'revenueKobo', weekMax),
  '</div>',

  '<p class="sub">Revenue by category</p>',
  '<div class="table-wrap"><table>',
  '<thead><tr><th>Category</th><th>Revenue</th><th>Units</th><th>Share</th></tr></thead><tbody>',
  report.byCategory
    .map((c) => '<tr><td>' + esc(c.category) + '</td><td>' + esc(formatMoney(c.revenueKobo)) + '</td><td>' + c.units + '</td><td>' + c.share + '%</td></tr>')
    .join(''),
  '</tbody></table></div>',

  report.bestDay
    ? '<p class="sub">Best and weakest days</p><ul class="ticks">' +
      '<li>Best: <strong>' + esc(formatDateLabel(report.bestDay.date)) + '</strong> — ' + esc(formatMoney(report.bestDay.revenueKobo)) + '</li>' +
      '<li>Weakest: <strong>' + esc(formatDateLabel(report.worstDay.date)) + '</strong> — ' + esc(formatMoney(report.worstDay.revenueKobo)) + '</li>' +
      '</ul>'
    : '',

  report.restock.length
    ? '<p class="sub">Restock — no sales in this period</p><div class="table-wrap"><table>' +
      '<thead><tr><th>Item</th><th>In stock</th></tr></thead><tbody>' +
      report.restock.map((r) => '<tr><td>' + esc(r.item) + '</td><td>' + r.stock + '</td></tr>').join('') +
      '</tbody></table></div>'
    : '',

  report.warnings.count
    ? '<div class="warnbox"><strong>' + report.warnings.count + ' row(s) skipped</strong><ul>' +
      report.warnings.sample.map((w) => '<li>' + esc(w) + '</li>').join('') +
      '</ul></div>'
    : '',

  '</div>'
].join('\n');

const source = fs.readFileSync(INDEX, 'utf8');
const start = source.indexOf('<!-- REPORT:START -->');
const end = source.indexOf('<!-- REPORT:END -->');
if (start === -1 || end === -1) {
  console.error('docs/index.html is missing the REPORT markers');
  process.exit(1);
}

const before = source.slice(0, start + '<!-- REPORT:START -->'.length);
const after = source.slice(end);
fs.writeFileSync(INDEX, before + '\n' + html + '\n' + after);
fs.writeFileSync(path.join(DOCS, 'report.json'), JSON.stringify(payload, null, 2) + '\n');

console.log('docs updated — report embedded in docs/index.html, docs/report.json written');
