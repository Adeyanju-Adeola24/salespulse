/**
 * SalesPulse - CSV reading and row mapping.
 *
 * The parser is hand written on purpose: no dependencies, and it handles the
 * things real exports do (quoted fields with commas, escaped quotes, CRLF
 * line endings and a byte order mark).
 */
import fs from 'node:fs';
import { parseMoney, parseDate } from './format.js';

/**
 * Parse CSV text into an array of arrays.
 * @param {string} text
 * @returns {string[][]}
 */
export function parseCsv(text) {
  let input = String(text ?? '');
  if (input.charCodeAt(0) === 0xfeff) input = input.slice(1); // strip BOM

  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;
  let sawContent = false;

  for (let i = 0; i < input.length; i += 1) {
    const ch = input[i];

    if (inQuotes) {
      if (ch === '"') {
        if (input[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
      sawContent = true;
      continue;
    }
    if (ch === ',') {
      row.push(field);
      field = '';
      sawContent = true;
      continue;
    }
    if (ch === '\r') continue; // CRLF: the \n handles the line break
    if (ch === '\n') {
      row.push(field);
      if (row.length > 1 || row[0].trim() !== '') rows.push(row);
      row = [];
      field = '';
      sawContent = false;
      continue;
    }
    field += ch;
    if (ch.trim() !== '') sawContent = true;
  }

  if (field !== '' || row.length > 0) {
    row.push(field);
    if (row.length > 1 || row[0].trim() !== '') rows.push(row);
  }

  return rows;
}

/** Read a CSV file from disk and parse it. */
export function readCsvFile(file) {
  return parseCsv(fs.readFileSync(file, 'utf8'));
}

const ALIASES = {
  date: ['date', 'day', 'order date', 'order_date', 'transaction date', 'created at', 'created_at', 'timestamp', 'sold on'],
  product: ['product', 'product name', 'item', 'item name', 'name', 'sku', 'description', 'article'],
  qty: ['quantity', 'qty', 'units', 'count', 'items sold', 'units sold', 'quantity sold'],
  unitPrice: ['unit_price', 'unit price', 'price', 'selling price', 'rate', 'unit'],
  revenue: ['revenue', 'amount', 'total', 'total sales', 'total_sales', 'sales', 'value', 'gross', 'gross sales', 'turnover'],
  category: ['category', 'category name', 'type', 'group', 'department', 'section']
};

function normaliseHeader(value) {
  return String(value ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
}

function mapHeader(headerRow) {
  const map = {};
  headerRow.forEach((cell, index) => {
    const key = normaliseHeader(cell);
    if (!key) return;
    for (const [field, names] of Object.entries(ALIASES)) {
      if (map[field] !== undefined) continue;
      if (names.includes(key)) {
        map[field] = index;
        return;
      }
    }
  });
  return map;
}

/**
 * Turn raw CSV rows into clean records.
 *
 * A record is { date, product, qty, unitPriceKobo, revenueKobo, category }.
 * Rows that cannot be understood are skipped and counted as warnings.
 *
 * @param {string[][]} rows
 * @returns {{ records: object[], warnings: string[] }}
 */
export function mapRows(rows) {
  const warnings = [];
  const records = [];

  if (!rows.length) return { records, warnings };

  const header = mapHeader(rows[0]);
  if (header.product === undefined) {
    warnings.push('no product column found - expected a column named product, item, name or sku');
    return { records, warnings };
  }

  const cell = (row, index) => (index === undefined ? '' : String(row[index] ?? '').trim());

  for (let r = 1; r < rows.length; r += 1) {
    const row = rows[r];
    if (!row || row.every((c) => String(c ?? '').trim() === '')) continue;

    const line = r + 1; // 1-based, header is line 1
    const product = cell(row, header.product);
    if (!product) {
      warnings.push('line ' + line + ': no product name');
      continue;
    }

    let qty = 1;
    if (header.qty !== undefined) {
      const raw = cell(row, header.qty);
      if (raw !== '') {
        const parsed = Number(raw.replace(/,/g, ''));
        if (!Number.isFinite(parsed) || parsed <= 0) {
          warnings.push('line ' + line + ': unusable quantity "' + raw + '"');
          continue;
        }
        qty = Math.round(parsed);
      } else {
        qty = 0;
      }
    }

    let unitPriceKobo = null;
    if (header.unitPrice !== undefined) {
      unitPriceKobo = parseMoney(cell(row, header.unitPrice));
    }

    let revenueKobo = null;
    if (header.revenue !== undefined) {
      revenueKobo = parseMoney(cell(row, header.revenue));
    }

    if (revenueKobo === null && unitPriceKobo !== null && qty > 0) {
      revenueKobo = unitPriceKobo * qty;
    }

    if (revenueKobo === null) {
      warnings.push('line ' + line + ': no usable amount');
      continue;
    }

    let date = null;
    if (header.date !== undefined) {
      date = parseDate(cell(row, header.date));
      if (!date) {
        warnings.push('line ' + line + ': unreadable date "' + cell(row, header.date) + '"');
      }
    } else {
      warnings.push('no date column found - weekday and date figures are unavailable');
    }

    const category = header.category !== undefined ? cell(row, header.category) : '';

    records.push({
      line: line,
      date: date,
      product: product,
      qty: qty,
      unitPriceKobo: unitPriceKobo,
      revenueKobo: revenueKobo,
      category: category || 'Uncategorised'
    });
  }

  return { records, warnings };
}

/**
 * Read a stock CSV into { item, stock } rows.
 * Expects an item column (item, product, name or sku) and a stock column
 * (stock, qty, quantity, units, on hand).
 */
export function mapStockRows(rows) {
  const items = [];
  if (!rows.length) return items;

  const itemNames = ['item', 'product', 'product name', 'name', 'sku', 'description', 'article'];
  const stockNames = ['stock', 'stock level', 'on hand', 'in stock', 'qty', 'quantity', 'units', 'count'];

  const header = rows[0].map(normaliseHeader);
  const itemIndex = header.findIndex((cell) => itemNames.includes(cell));
  const stockIndex = header.findIndex((cell) => stockNames.includes(cell));
  if (itemIndex === -1) return items;

  for (let r = 1; r < rows.length; r += 1) {
    const row = rows[r];
    if (!row) continue;
    const name = String(row[itemIndex] ?? '').trim();
    if (!name) continue;
    const raw = stockIndex === -1 ? '' : String(row[stockIndex] ?? '').trim();
    const stock = raw === '' ? 0 : Math.max(0, Math.round(Number(raw.replace(/,/g, '')) || 0));
    items.push({ item: name, stock: stock });
  }

  return items;
}
