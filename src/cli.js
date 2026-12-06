#!/usr/bin/env node
/**
 * SalesPulse - turn a sales CSV into a clear report.
 *
 *   node src/cli.js --input sales.csv
 *   node src/cli.js --input sales.csv --format md --out report.md
 *   node src/cli.js --input sales.csv --stock stock.csv --since 2026-11-01
 *
 * Exit codes: 0 ok, 1 bad input, 2 no usable rows.
 */
import fs from 'node:fs';
import path from 'node:path';
import { readCsvFile, mapRows, mapStockRows } from './csv.js';
import { buildReport, renderText, renderMarkdown, renderJson } from './report.js';
import { parseDate } from './format.js';

const HELP = `
  salespulse — turn a sales CSV into a clear report

  Usage
    node src/cli.js --input <file.csv> [options]

  Options
    -i, --input <file>    sales CSV to read (required)
    -f, --format <fmt>    text (default), md or json
    -o, --out <file>      write the report to a file instead of the terminal
        --stock <file>    stock CSV, to list items that did not sell
        --since <date>    only count rows on or after this date (YYYY-MM-DD)
        --top <n>         how many products to show (default 5)
    -h, --help            show this help

  Columns are matched by name, so most exports work as they are:
    date, product, quantity, unit_price, revenue, category
  A revenue column is optional — it is calculated from unit price × quantity.

  Examples
    node src/cli.js --input sample-data/sales-sample.csv
    node src/cli.js --input sales.csv --stock stock.csv --format md --out report.md
    node src/cli.js --input sales.csv --format json | jq .totals.revenue
`;

function parseArgs(argv) {
  const options = {
    input: null,
    format: 'text',
    out: null,
    stock: null,
    since: null,
    top: 5,
    help: false
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    const next = () => {
      const value = argv[i + 1];
      if (value === undefined || value.startsWith('-')) {
        throw new Error('missing value for ' + arg);
      }
      i += 1;
      return value;
    };

    switch (arg) {
      case '-h': case '--help': options.help = true; break;
      case '-i': case '--input': options.input = next(); break;
      case '-f': case '--format': options.format = next(); break;
      case '-o': case '--out': options.out = next(); break;
      case '--stock': options.stock = next(); break;
      case '--since': options.since = next(); break;
      case '--top': options.top = Number(next()); break;
      default:
        throw new Error('unknown option "' + arg + '"');
    }
  }

  if (!['text', 'md', 'json'].includes(options.format)) {
    throw new Error('--format must be text, md or json');
  }
  if (options.top !== 5 && (!Number.isInteger(options.top) || options.top < 1)) {
    throw new Error('--top must be a whole number of 1 or more');
  }
  if (options.since) {
    const iso = parseDate(options.since);
    if (!iso) throw new Error('--since must be a date like 2026-11-01');
    options.since = iso;
  }

  return options;
}

function fail(message, code = 1) {
  process.stderr.write('salespulse: ' + message + '\n');
  process.exit(code);
}

function main(argv) {
  let options;
  try {
    options = parseArgs(argv);
  } catch (err) {
    fail(err.message + '\n' + HELP);
    return;
  }

  if (options.help) {
    process.stdout.write(HELP + '\n');
    return;
  }
  if (!options.input) {
    fail('--input is required\n' + HELP);
    return;
  }
  if (!fs.existsSync(options.input)) {
    fail('file not found: ' + options.input);
    return;
  }

  let records;
  let warnings;
  try {
    const mapped = mapRows(readCsvFile(options.input));
    records = mapped.records;
    warnings = mapped.warnings;
  } catch (err) {
    fail('could not read ' + options.input + ': ' + err.message);
    return;
  }

  if (options.since) {
    records = records.filter((r) => r.date && r.date >= options.since);
  }

  if (!records.length) {
    fail('no usable rows in ' + path.basename(options.input) + (options.since ? ' after ' + options.since : ''), 2);
    return;
  }

  let stock = [];
  if (options.stock) {
    if (!fs.existsSync(options.stock)) {
      fail('stock file not found: ' + options.stock);
      return;
    }
    stock = mapStockRows(readCsvFile(options.stock));
  }

  const report = buildReport(records, { top: options.top, stock: stock, warnings: warnings });

  let output;
  if (options.format === 'json') output = renderJson(report);
  else if (options.format === 'md') output = renderMarkdown(report);
  else output = renderText(report);

  if (options.out) {
    fs.writeFileSync(options.out, output);
    process.stdout.write('Report written to ' + options.out + '\n');
  } else {
    process.stdout.write(output);
  }
}

main(process.argv.slice(2));
