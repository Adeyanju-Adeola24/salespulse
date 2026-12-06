# SalesPulse

**Turn a sales CSV into a clear report.** Revenue, best sellers, weekday patterns and a restock list — from your terminal, with no dependencies, no account and no build step.

Built for anyone who keeps sales in a spreadsheet: a market trader, a small shop owner, or a developer with an order export they never look at again.

```
node src/cli.js --input sales.csv --stock stock.csv --format md --out report.md
```

---

## What you get

```
  SALESPULSE — sales report
  ────────────────────────────────────────────────────
  Period      Tue 01 Dec 2026  →  Mon 14 Dec 2026  (14 days)
  Revenue     ₦904,600.00
  Orders      22 line items · 51 units · 19 products
  Avg order   ₦41,118.18

  TOP PRODUCTS
   1. Infinix Hot 30 5G           ₦148,000   16%  ████████████████████████
   2. Anker 20W Fast Charger       ₦92,500   10%  ███████████████
   3. Adire Ankara Shirt           ₦88,000   10%  ██████████████
   4. Vegetable Oil 25L            ₦63,000    7%  ██████████
   5. Oraimo 20000mAh Power Bank   ₦54,000    6%  █████████

  REVENUE BY WEEKDAY
  Monday           ₦66,500    7%  ████████
  Tuesday         ₦129,500   14%  ████████████████
  Wednesday       ₦159,000   18%  ███████████████████
  Thursday        ₦103,400   11%  █████████████
  Friday          ₦197,000   22%  ████████████████████████
  Saturday        ₦171,000   19%  ███████████████████
  Sunday           ₦78,200    9%  ██████████

  REVENUE BY CATEGORY
  Phones and Accessories      ₦216,000   24%
  Electronics                 ₦188,500   21%
  Groceries                   ₦176,500   20%
  Fashion                     ₦127,500   14%
  Home and Kitchen             ₦83,500    9%
  Handmade                     ₦57,400    6%
  Sports                       ₦28,500    3%
  Beauty                       ₦26,700    3%

  BEST DAY     Fri 11 Dec 2026  ₦148,000.00
  WEAKEST DAY  Mon 14 Dec 2026  ₦12,500.00

  RESTOCK — no sales in this period (lowest stock first)
  Phone Stand Holder               17 in stock
  USB-C Braided Cable 1m           40 in stock

  2 row(s) skipped
    - line 24: no product name
    - line 25: no usable amount
```

---

## Install and run

```bash
git clone https://github.com/Adeyanju-Adeola24/salespulse.git
cd salespulse
npm test        # 48 tests
npm run demo    # report on the bundled sample data
```

Node 22.5 or newer. There are **no dependencies** — the CSV parser, the report maths and the money handling are all in this repo.

## Options

| Flag | What it does |
|---|---|
| `-i, --input <file>` | Sales CSV to read (required) |
| `-f, --format <fmt>` | `text` (default), `md` or `json` |
| `-o, --out <file>` | Write the report to a file instead of the terminal |
| `--stock <file>` | Stock CSV, to list items that did not sell |
| `--since <date>` | Only count rows on or after this date |
| `--top <n>` | How many products to show (default 5) |
| `-h, --help` | Show the help text |

Exit codes: `0` success, `1` bad input or missing file, `2` no usable rows.

## Your CSV

Columns are matched **by name**, so most exports work untouched.

```csv
Date,Product,Quantity,Unit Price,Revenue,Category
01/12/2026,Anker 20W Fast Charger,2,18500,37000,Electronics
01/12/2026,"Palm Kernel Oil 5L, Food Grade",1,12500,12500,Groceries
```

| Field | Also accepted as |
|---|---|
| `date` | day, order date, transaction date, created at, timestamp |
| `product` | item, name, sku, description, article |
| `quantity` | qty, units, count, items sold |
| `unit_price` | price, selling price, rate, unit |
| `revenue` | amount, total, sales, value, gross, turnover |
| `category` | type, group, department, section |

- A `revenue` column is **optional** — it is calculated as `unit_price × quantity`.
- Dates may be `YYYY-MM-DD` or `DD/MM/YYYY`.
- Money may be `12500`, `12,500.00` or `₦12,500.00`.

A stock file only needs an item column and a stock column:

```csv
Item,Stock
USB-C Braided Cable 1m,40
Phone Stand Holder,17
```

## What it is careful about

- **Money is integer kobo.** `0.1 + 0.2` is `₦0.30`, not `₦0.2999999`.
- **Quoted fields keep their commas.** `Palm Kernel Oil 5L, Food Grade` is one product, not two columns.
- **CRLF line endings and a byte order mark** are handled.
- **Broken rows never crash the run.** A row with no product name or no usable amount is skipped and counted in the warnings line.
- **Impossible dates** (`31/02/2026`) are rejected instead of silently becoming March.

## Output formats

```bash
node src/cli.js --input sales.csv                       # readable terminal report
node src/cli.js --input sales.csv --format md --out r.md  # markdown, for a README or email
node src/cli.js --input sales.csv --format json | jq .totals.revenue
```

The JSON payload has a stable shape:

```json
{
  "generatedAt": "2026-12-06T07:25:23.700Z",
  "range": { "from": "2026-12-01", "to": "2026-12-14", "days": 14 },
  "totals": { "revenue": 904600, "revenueKobo": 90460000, "orders": 22, "units": 51, "averageOrder": 41118.18, "products": 19, "categories": 8 },
  "topProducts": [{ "product": "Infinix Hot 30 5G", "revenue": 148000, "units": 1, "share": 16 }],
  "byWeekday": [{ "weekday": "Monday", "revenue": 66500, "units": 10, "share": 7 }],
  "byCategory": [{ "category": "Phones and Accessories", "revenue": 216000, "units": 9, "share": 24 }],
  "bestDay": { "date": "2026-12-11", "revenueKobo": 14800000 },
  "worstDay": { "date": "2026-12-14", "revenueKobo": 1250000 },
  "restock": [{ "item": "Phone Stand Holder", "stock": 17 }],
  "warnings": { "count": 2, "sample": ["line 24: no product name"] }
}
```

## Project layout

```
src/cli.js       argument parsing, --help, exit codes
src/csv.js       CSV parser (quotes, commas, CRLF, BOM) and row mapping
src/report.js    the report maths and the three output formats
src/format.js    money and date helpers
scripts/         docs generator
sample-data/     a sales CSV and a stock CSV to try it with
test/            48 tests
docs/            the published page, with a real generated report
```

## Tests

```bash
npm test
```

48 tests covering quoted fields with commas, CRLF, BOM, missing columns, skipped rows, date filtering, both date formats, kobo arithmetic, and the shape of the markdown and JSON output.

## Licence

MIT.
