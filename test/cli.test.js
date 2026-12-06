/**
 * SalesPulse - command line tests. These run the real CLI.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const CLI = path.join(ROOT, 'src', 'cli.js');
const SAMPLE = path.join(ROOT, 'sample-data', 'sales-sample.csv');
const STOCK = path.join(ROOT, 'sample-data', 'stock-sample.csv');

function run(args, options = {}) {
  return spawnSync(process.execPath, [CLI].concat(args), {
    encoding: 'utf8',
    cwd: ROOT,
    ...options
  });
}

test('--help prints usage and exits cleanly', () => {
  const res = run(['--help']);
  assert.equal(res.status, 0);
  assert.match(res.stdout, /salespulse/);
  assert.match(res.stdout, /--input/);
});

test('a missing --input is an error', () => {
  const res = run([]);
  assert.equal(res.status, 1);
  assert.match(res.stderr, /--input is required/);
});

test('a missing file is an error', () => {
  const res = run(['--input', 'does-not-exist.csv']);
  assert.equal(res.status, 1);
  assert.match(res.stderr, /file not found/);
});

test('an unknown option is an error', () => {
  const res = run(['--nope']);
  assert.equal(res.status, 1);
  assert.match(res.stderr, /unknown option/);
});

test('a bad --format is an error', () => {
  const res = run(['--input', SAMPLE, '--format', 'pdf']);
  assert.equal(res.status, 1);
  assert.match(res.stderr, /--format must be/);
});

test('a file with no usable rows exits with code 2', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'salespulse-'));
  const file = path.join(dir, 'empty.csv');
  fs.writeFileSync(file, 'Date,Product,Revenue\n2026-12-06,,1000\n');
  const res = run(['--input', file]);
  assert.equal(res.status, 2);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('the sample data produces a report with a total and warnings', () => {
  const res = run(['--input', SAMPLE]);
  assert.equal(res.status, 0);
  assert.match(res.stdout, /SALESPULSE/);
  assert.match(res.stdout, /₦/);
  assert.match(res.stdout, /row\(s\) skipped/);
});

test('--format md writes a markdown report to a file', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'salespulse-'));
  const out = path.join(dir, 'report.md');
  const res = run(['--input', SAMPLE, '--format', 'md', '--out', out]);
  assert.equal(res.status, 0);
  const md = fs.readFileSync(out, 'utf8');
  assert.match(md, /# Sales report/);
  assert.match(md, /## Top products/);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('--format json prints valid json', () => {
  const res = run(['--input', SAMPLE, '--format', 'json']);
  assert.equal(res.status, 0);
  const parsed = JSON.parse(res.stdout);
  assert.ok(parsed.totals.revenue > 0);
  assert.ok(Array.isArray(parsed.topProducts));
});

test('--stock adds a restock list', () => {
  const res = run(['--input', SAMPLE, '--stock', STOCK, '--format', 'json']);
  const parsed = JSON.parse(res.stdout);
  assert.ok(parsed.restock.length >= 2);
  assert.ok(parsed.restock.some((r) => r.item === 'USB-C Braided Cable 1m'));
});

test('--since only counts rows on or after that date', () => {
  const res = run(['--input', SAMPLE, '--since', '2026-12-10', '--format', 'json']);
  const parsed = JSON.parse(res.stdout);
  assert.equal(parsed.range.from, '2026-12-10');
  const full = JSON.parse(run(['--input', SAMPLE, '--format', 'json']).stdout);
  assert.ok(parsed.totals.revenue < full.totals.revenue);
});

test('--top limits the product table', () => {
  const res = run(['--input', SAMPLE, '--top', '2', '--format', 'json']);
  const parsed = JSON.parse(res.stdout);
  assert.equal(parsed.topProducts.length, 2);
});
