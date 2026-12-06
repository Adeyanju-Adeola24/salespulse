/**
 * SalesPulse - CSV parsing and row mapping tests.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseCsv, mapRows, mapStockRows } from '../src/csv.js';

test('parseCsv reads simple rows', () => {
  const rows = parseCsv('a,b\n1,2\n3,4');
  assert.deepEqual(rows, [['a', 'b'], ['1', '2'], ['3', '4']]);
});

test('parseCsv keeps commas inside quoted fields', () => {
  const rows = parseCsv('name,note\n"Palm Kernel Oil 5L, Food Grade","large, sealed"');
  assert.deepEqual(rows[1], ['Palm Kernel Oil 5L, Food Grade', 'large, sealed']);
});

test('parseCsv unescapes doubled quotes', () => {
  const rows = parseCsv('name\n"He said ""buy"""');
  assert.equal(rows[1][0], 'He said "buy"');
});

test('parseCsv handles CRLF line endings and a byte order mark', () => {
  const rows = parseCsv('\uFEFFDate,Product\r\n2026-12-06,Charger\r\n');
  assert.equal(rows.length, 2);
  assert.deepEqual(rows[0], ['Date', 'Product']);
  assert.deepEqual(rows[1], ['2026-12-06', 'Charger']);
});

test('parseCsv skips blank lines', () => {
  const rows = parseCsv('a,b\n\n1,2\n\n');
  assert.equal(rows.length, 2);
});

test('mapRows matches columns by name and accepts aliases', () => {
  const { records, warnings } = mapRows(parseCsv(
    'Order Date,SKU,Qty,Amount,Department\n2026-12-06,Charger,2,37000,Electronics'
  ));
  assert.equal(warnings.length, 0);
  assert.equal(records.length, 1);
  assert.equal(records[0].product, 'Charger');
  assert.equal(records[0].qty, 2);
  assert.equal(records[0].revenueKobo, 3700000);
  assert.equal(records[0].category, 'Electronics');
  assert.equal(records[0].date, '2026-12-06');
});

test('mapRows calculates revenue from unit price times quantity', () => {
  const { records } = mapRows(parseCsv(
    'Date,Product,Quantity,Unit Price\n2026-12-06,Charger,3,18500'
  ));
  assert.equal(records[0].revenueKobo, 5550000);
  assert.equal(records[0].unitPriceKobo, 1850000);
});

test('mapRows skips a row with no product name and warns', () => {
  const { records, warnings } = mapRows(parseCsv(
    'Date,Product,Revenue\n2026-12-06,,1000\n2026-12-06,Charger,2000'
  ));
  assert.equal(records.length, 1);
  assert.equal(warnings.length, 1);
  assert.match(warnings[0], /no product name/);
});

test('mapRows skips a row with no usable amount and warns', () => {
  const { records, warnings } = mapRows(parseCsv(
    'Date,Product,Revenue\n2026-12-06,Mystery Item,\n2026-12-06,Charger,2000'
  ));
  assert.equal(records.length, 1);
  assert.match(warnings[0], /no usable amount/);
});

test('mapRows keeps a row with an unreadable date but warns about it', () => {
  const { records, warnings } = mapRows(parseCsv(
    'Date,Product,Revenue\n31/02/2026,Charger,2000'
  ));
  assert.equal(records.length, 1);
  assert.equal(records[0].date, null);
  assert.match(warnings[0], /unreadable date/);
});

test('mapRows rejects a file with no product column', () => {
  const { records, warnings } = mapRows(parseCsv('Date,Revenue\n2026-12-06,2000'));
  assert.equal(records.length, 0);
  assert.match(warnings[0], /no product column/);
});

test('mapRows reads dates in DD/MM/YYYY', () => {
  const { records } = mapRows(parseCsv(
    'Date,Product,Revenue\n06/12/2026,Charger,37000'
  ));
  assert.equal(records[0].date, '2026-12-06');
});

test('mapStockRows reads item and stock columns', () => {
  const items = mapStockRows(parseCsv('Item,Stock\nCharger,18\nSpeaker,0'));
  assert.deepEqual(items, [{ item: 'Charger', stock: 18 }, { item: 'Speaker', stock: 0 }]);
});
