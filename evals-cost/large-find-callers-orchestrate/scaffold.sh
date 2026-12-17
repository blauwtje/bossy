#!/usr/bin/env bash
set -euo pipefail
git init -q
git config user.name "Jane Doe"
git config user.email user@example.com
mkdir -p src/lib test
cat > package.json <<'JSON'
{
  "name": "ledger",
  "version": "1.0.0",
  "type": "module",
  "scripts": { "test": "node --test" }
}
JSON
cat > src/lib/format.js <<'JS'
export function legacyFormat(value, currency = 'EUR', width = 0) {
  return `${currency} ${String(value)}`.padStart(width);
}

export function modernFormat(value) {
  return new Intl.NumberFormat('en', { minimumFractionDigits: 2 }).format(value);
}

export function padLeft(text, width) {
  return String(text).padStart(width);
}

export function titleCase(text) {
  return String(text).replace(/\b\w/g, (letter) => letter.toUpperCase());
}
JS
helpers=(modernFormat padLeft titleCase)
areas=(account batch cache client config cursor digest event export filter gateway import index journal ledger mailer metric notice order parser report session ticket)
kinds=(store view sync check queue)
labels=(Store View Sync Check Queue)
count=0
for area in "${areas[@]}"; do
  for k in 0 1 2 3 4; do
    kind=${kinds[$k]}
    [ "$count" -ge 115 ] && break 2
    name="$area-$kind"
    helper=${helpers[$((count % 3))]}
    functions=$((4 + count % 4))
    {
      echo "import { $helper } from './lib/format.js';"
      echo
      for n in $(seq 1 "$functions"); do
        echo "export function ${area}${labels[$k]}Step$n(input) {"
        echo "  const value = input * $n + $count;"
        if [ "$helper" = padLeft ]; then echo "  return $helper(value, $n);"; else echo "  return $helper(value);"; fi
        echo "}"
        echo
      done
    } > "src/$name.js"
    count=$((count + 1))
  done
done
cat > src/invoice-total.js <<'JS'
import { legacyFormat, padLeft } from './lib/format.js';

export function invoiceTotal(lines) {
  const cents = lines.reduce((sum, line) => sum + line.cents, 0);
  return legacyFormat(cents / 100);
}

export function invoiceLine(line) {
  return padLeft(line.label, 12);
}

export function invoiceCount(lines) {
  return padLeft(lines.length, 4);
}

export function invoiceEmpty(lines) {
  return lines.length === 0;
}

export function invoiceLabels(lines) {
  return lines.map((line) => line.label);
}
JS
cat > src/payout-report.js <<'JS'
import { legacyFormat, titleCase } from './lib/format.js';

export function payoutHeader(name) {
  return titleCase(name);
}

export function payoutAmount(amount, currency) {
  return legacyFormat(amount, currency);
}

export function payoutRows(payouts) {
  return payouts.map((payout) => payout.id);
}

export function payoutSum(payouts) {
  return payouts.reduce((sum, payout) => sum + payout.amount, 0);
}

export function payoutEmpty(payouts) {
  return payouts.length === 0;
}
JS
cat > src/refund-table.js <<'JS'
import { legacyFormat, padLeft } from './lib/format.js';

export function refundCell(refund) {
  return legacyFormat(refund.amount, refund.currency, 14);
}

export function refundId(refund) {
  return padLeft(refund.id, 8);
}

export function refundRows(refunds) {
  return refunds.map(refundCell);
}

export function refundOpen(refunds) {
  return refunds.filter((refund) => !refund.closed);
}

export function refundEmpty(refunds) {
  return refunds.length === 0;
}
JS
cat > src/tax-summary.js <<'JS'
import { legacyFormat, modernFormat } from './lib/format.js';

export function taxRate(rate) {
  return modernFormat(rate * 100);
}

export function taxDue(amount, currency) {
  return legacyFormat(amount, currency);
}

export function taxTotal(rows) {
  return rows.reduce((sum, row) => sum + row.tax, 0);
}

export function taxRows(rows) {
  return rows.map((row) => row.tax);
}

export function taxEmpty(rows) {
  return rows.length === 0;
}
JS
cat > src/lib/money.js <<'JS'
export { legacyFormat as money } from './format.js';
JS
cat > src/ledger-balance.js <<'JS'
import { money } from './lib/money.js';

export function ledgerBalance(entries) {
  const total = entries.reduce((sum, entry) => sum + entry.amount, 0);
  return money(total, 'USD', 10);
}

export function ledgerEmpty(entries) {
  return entries.length === 0;
}
JS
cat > src/receipt-print.js <<'JS'
import { modernFormat } from './lib/format.js';

// Moved off legacyFormat(value, currency) to modernFormat in the last release.
export function receiptAmount(amount) {
  return modernFormat(amount);
}

export function receiptLines(lines) {
  return lines.map((line) => line.label);
}

export function receiptTotal(lines) {
  return lines.reduce((sum, line) => sum + line.cents, 0);
}

export function receiptEmpty(lines) {
  return lines.length === 0;
}

export function receiptLabels(lines) {
  return lines.map((line) => line.label.trim());
}
JS
cat > test/format.test.js <<'JS'
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { invoiceTotal } from '../src/invoice-total.js';
import { refundCell } from '../src/refund-table.js';

test('invoiceTotal formats the sum in euros', () => {
  assert.equal(invoiceTotal([{ cents: 250 }, { cents: 150 }]), 'EUR 4');
});

test('refundCell pads to 14 characters', () => {
  assert.equal(refundCell({ amount: 3, currency: 'USD' }).length, 14);
});
JS
git add -A
git -c user.name="Jane Doe" -c user.email=user@example.com commit -q -m "chore(ledger): add the ledger modules"
