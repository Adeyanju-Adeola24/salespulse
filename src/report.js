/**
 * SalesPulse - the report maths and the three output formats.
 */
import {
  WEEKDAYS,
  formatMoney,
  formatMoneyShort,
  formatDateLabel,
  weekdayOf,
  percent
} from './format.js';

const WEEKDAY_ORDER = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

/**
 * Build the report object from clean records.
 *
 * @param {object[]} records  from mapRows()
 * @param {object}   options  { top: number, stock: [{item, stock}], warnings: string[] }
 */
export function buildReport(records, options = {}) {
  const top = Number(options.top) > 0 ? Number(options.top) : 5;
  const stock = Array.isArray(options.stock) ? options.stock : [];
  const warnings = Array.isArray(options.warnings) ? options.warnings : [];

  const revenueKobo = records.reduce((sum, r) => sum + r.revenueKobo, 0);
  const units = records.reduce((sum, r) => sum + (r.qty || 0), 0);
  const orders = records.length;

  const productMap = new Map();
  const categoryMap = new Map();
  const weekdayMap = new Map();
  const dayMap = new Map();
  const dates = [];

  records.forEach((record) => {
    const product = productMap.get(record.product) || { product: record.product, revenueKobo: 0, units: 0, orders: 0 };
    product.revenueKobo += record.revenueKobo;
    product.units += record.qty || 0;
    product.orders += 1;
    productMap.set(record.product, product);

    const category = categoryMap.get(record.category) || { category: record.category, revenueKobo: 0, units: 0 };
    category.revenueKobo += record.revenueKobo;
    category.units += record.qty || 0;
    categoryMap.set(record.category, category);

    if (record.date) {
      dates.push(record.date);
      const day = weekdayOf(record.date);
      const bucket = weekdayMap.get(day) || { weekday: day, revenueKobo: 0, units: 0 };
      bucket.revenueKobo += record.revenueKobo;
      bucket.units += record.qty || 0;
      weekdayMap.set(day, bucket);

      const dayBucket = dayMap.get(record.date) || { date: record.date, revenueKobo: 0 };
      dayBucket.revenueKobo += record.revenueKobo;
      dayMap.set(record.date, dayBucket);
    }
  });

  dates.sort();
  const range = dates.length
    ? { from: dates[0], to: dates[dates.length - 1], days: daysBetween(dates[0], dates[dates.length - 1]) }
    : null;

  const topProducts = [...productMap.values()]
    .sort((a, b) => b.revenueKobo - a.revenueKobo || a.product.localeCompare(b.product))
    .slice(0, top)
    .map((p) => ({ ...p, share: percent(p.revenueKobo, revenueKobo) }));

  const byWeekday = WEEKDAY_ORDER
    .map((day) => weekdayMap.get(day) || { weekday: day, revenueKobo: 0, units: 0 })
    .map((entry) => ({ ...entry, share: percent(entry.revenueKobo, revenueKobo) }));

  const byCategory = [...categoryMap.values()]
    .sort((a, b) => b.revenueKobo - a.revenueKobo || a.category.localeCompare(b.category))
    .map((c) => ({ ...c, share: percent(c.revenueKobo, revenueKobo) }));

  const dayTotals = [...dayMap.values()].sort((a, b) => b.revenueKobo - a.revenueKobo);
  const bestDay = dayTotals.length ? dayTotals[0] : null;
  const worstDay = dayTotals.length ? dayTotals[dayTotals.length - 1] : null;

  const soldNames = new Set([...productMap.keys()].map((name) => name.toLowerCase()));
  const restock = stock
    .filter((entry) => !soldNames.has(entry.item.toLowerCase()))
    .sort((a, b) => a.stock - b.stock || a.item.localeCompare(b.item))
    .map((entry) => ({ item: entry.item, stock: entry.stock }));

  return {
    generatedAt: new Date().toISOString(),
    range: range,
    totals: {
      revenueKobo: revenueKobo,
      orders: orders,
      units: units,
      averageOrderKobo: orders ? Math.round(revenueKobo / orders) : 0,
      products: productMap.size,
      categories: categoryMap.size
    },
    topProducts: topProducts,
    byWeekday: byWeekday,
    bestDay: bestDay,
    worstDay: worstDay,
    byCategory: byCategory,
    restock: restock,
    warnings: {
      count: warnings.length,
      sample: warnings.slice(0, 5)
    }
  };
}

function daysBetween(fromIso, toIso) {
  const a = Date.parse(fromIso + 'T00:00:00Z');
  const b = Date.parse(toIso + 'T00:00:00Z');
  if (Number.isNaN(a) || Number.isNaN(b)) return 0;
  return Math.round((b - a) / 86400000) + 1;
}

/* ───────────── terminal output ───────────── */

function bar(value, max, width = 24) {
  if (!max || value <= 0) return '';
  const filled = Math.max(1, Math.round((value / max) * width));
  return '█'.repeat(Math.min(width, filled));
}

export function renderText(report) {
  const lines = [];
  const t = report.totals;

  lines.push('');
  lines.push('  SALESPULSE — sales report');
  lines.push('  ' + '─'.repeat(52));
  if (report.range) {
    lines.push('  Period      ' + formatDateLabel(report.range.from) + '  →  ' + formatDateLabel(report.range.to) +
      '  (' + report.range.days + ' days)');
  } else {
    lines.push('  Period      no dated rows');
  }
  lines.push('  Revenue     ' + formatMoney(t.revenueKobo));
  lines.push('  Orders      ' + t.orders + ' line items · ' + t.units + ' units · ' + t.products + ' products');
  lines.push('  Avg order   ' + formatMoney(t.averageOrderKobo));
  lines.push('');

  if (report.topProducts.length) {
    const max = report.topProducts[0].revenueKobo;
    lines.push('  TOP PRODUCTS');
    report.topProducts.forEach((p, i) => {
      lines.push('  ' + String(i + 1).padStart(2) + '. ' + padRight(p.product, 28) +
        padLeft(formatMoneyShort(p.revenueKobo), 12) + '  ' + String(p.share).padStart(3) + '%  ' + bar(p.revenueKobo, max));
    });
    lines.push('');
  }

  const active = report.byWeekday.filter((d) => d.revenueKobo > 0);
  if (active.length) {
    const max = Math.max(...active.map((d) => d.revenueKobo));
    lines.push('  REVENUE BY WEEKDAY');
    report.byWeekday.forEach((d) => {
      lines.push('  ' + padRight(d.weekday, 12) + padLeft(formatMoneyShort(d.revenueKobo), 12) + '  ' +
        String(d.share).padStart(3) + '%  ' + bar(d.revenueKobo, max));
    });
    lines.push('');
  }

  if (report.byCategory.length) {
    lines.push('  REVENUE BY CATEGORY');
    report.byCategory.forEach((c) => {
      lines.push('  ' + padRight(c.category, 24) + padLeft(formatMoneyShort(c.revenueKobo), 12) + '  ' + String(c.share).padStart(3) + '%');
    });
    lines.push('');
  }

  if (report.bestDay) {
    lines.push('  BEST DAY     ' + formatDateLabel(report.bestDay.date) + '  ' + formatMoney(report.bestDay.revenueKobo));
    lines.push('  WEAKEST DAY  ' + formatDateLabel(report.worstDay.date) + '  ' + formatMoney(report.worstDay.revenueKobo));
    lines.push('');
  }

  if (report.restock.length) {
    lines.push('  RESTOCK — no sales in this period (lowest stock first)');
    report.restock.forEach((r) => {
      lines.push('  ' + padRight(r.item, 30) + padLeft(String(r.stock) + ' in stock', 14));
    });
    lines.push('');
  }

  if (report.warnings.count) {
    lines.push('  ' + report.warnings.count + ' row(s) skipped');
    report.warnings.sample.forEach((w) => lines.push('    - ' + w));
    if (report.warnings.count > report.warnings.sample.length) {
      lines.push('    - ... and ' + (report.warnings.count - report.warnings.sample.length) + ' more');
    }
    lines.push('');
  }

  lines.push('  Generated ' + report.generatedAt);
  lines.push('');
  return lines.join('\n');
}

function padRight(text, width) {
  const value = String(text);
  return value.length >= width ? value.slice(0, width) : value + ' '.repeat(width - value.length);
}

function padLeft(text, width) {
  const value = String(text);
  return value.length >= width ? value : ' '.repeat(width - value.length) + value;
}

/* ───────────── markdown output ───────────── */

export function renderMarkdown(report) {
  const t = report.totals;
  const out = [];

  out.push('# Sales report');
  out.push('');
  if (report.range) {
    out.push('**Period:** ' + formatDateLabel(report.range.from) + ' → ' + formatDateLabel(report.range.to) +
      ' (' + report.range.days + ' days)  ');
    out.push('**Generated:** ' + report.generatedAt);
  } else {
    out.push('**Period:** no dated rows  ');
    out.push('**Generated:** ' + report.generatedAt);
  }
  out.push('');
  out.push('| Total revenue | Orders | Units | Average order | Products |');
  out.push('|---|---|---|---|---|');
  out.push('| ' + formatMoney(t.revenueKobo) + ' | ' + t.orders + ' | ' + t.units + ' | ' +
    formatMoney(t.averageOrderKobo) + ' | ' + t.products + ' |');
  out.push('');

  if (report.topProducts.length) {
    out.push('## Top products');
    out.push('');
    out.push('| # | Product | Revenue | Units | Share |');
    out.push('|---|---|---|---|---|');
    report.topProducts.forEach((p, i) => {
      out.push('| ' + (i + 1) + ' | ' + p.product + ' | ' + formatMoney(p.revenueKobo) + ' | ' + p.units + ' | ' + p.share + '% |');
    });
    out.push('');
  }

  out.push('## Revenue by weekday');
  out.push('');
  out.push('| Day | Revenue | Units | Share |');
  out.push('|---|---|---|---|');
  report.byWeekday.forEach((d) => {
    out.push('| ' + d.weekday + ' | ' + formatMoney(d.revenueKobo) + ' | ' + d.units + ' | ' + d.share + '% |');
  });
  out.push('');

  if (report.byCategory.length) {
    out.push('## Revenue by category');
    out.push('');
    out.push('| Category | Revenue | Units | Share |');
    out.push('|---|---|---|---|');
    report.byCategory.forEach((c) => {
      out.push('| ' + c.category + ' | ' + formatMoney(c.revenueKobo) + ' | ' + c.units + ' | ' + c.share + '% |');
    });
    out.push('');
  }

  if (report.bestDay) {
    out.push('## Best and weakest days');
    out.push('');
    out.push('- **Best:** ' + formatDateLabel(report.bestDay.date) + ' — ' + formatMoney(report.bestDay.revenueKobo));
    out.push('- **Weakest:** ' + formatDateLabel(report.worstDay.date) + ' — ' + formatMoney(report.worstDay.revenueKobo));
    out.push('');
  }

  if (report.restock.length) {
    out.push('## Restock — no sales in this period');
    out.push('');
    out.push('| Item | In stock |');
    out.push('|---|---|');
    report.restock.forEach((r) => out.push('| ' + r.item + ' | ' + r.stock + ' |'));
    out.push('');
  }

  if (report.warnings.count) {
    out.push('## Skipped rows');
    out.push('');
    out.push(report.warnings.count + ' row(s) could not be read:');
    out.push('');
    report.warnings.sample.forEach((w) => out.push('- ' + w));
    if (report.warnings.count > report.warnings.sample.length) {
      out.push('- ... and ' + (report.warnings.count - report.warnings.sample.length) + ' more');
    }
    out.push('');
  }

  return out.join('\n');
}

/* ───────────── json output ───────────── */

export function toJsonPayload(report) {
  const t = report.totals;
  return {
    generatedAt: report.generatedAt,
    range: report.range,
    totals: {
      revenue: t.revenueKobo / 100,
      revenueKobo: t.revenueKobo,
      orders: t.orders,
      units: t.units,
      averageOrder: t.averageOrderKobo / 100,
      averageOrderKobo: t.averageOrderKobo,
      products: t.products,
      categories: t.categories
    },
    topProducts: report.topProducts.map((p) => ({
      product: p.product,
      revenue: p.revenueKobo / 100,
      revenueKobo: p.revenueKobo,
      units: p.units,
      share: p.share
    })),
    byWeekday: report.byWeekday.map((d) => ({
      weekday: d.weekday,
      revenue: d.revenueKobo / 100,
      revenueKobo: d.revenueKobo,
      units: d.units,
      share: d.share
    })),
    byCategory: report.byCategory.map((c) => ({
      category: c.category,
      revenue: c.revenueKobo / 100,
      revenueKobo: c.revenueKobo,
      units: c.units,
      share: c.share
    })),
    bestDay: report.bestDay,
    worstDay: report.worstDay,
    restock: report.restock,
    warnings: report.warnings
  };
}

export function renderJson(report) {
  return JSON.stringify(toJsonPayload(report), null, 2) + '\n';
}

export { WEEKDAYS };
