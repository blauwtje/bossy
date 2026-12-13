import assert from 'node:assert/strict';
import path from 'node:path';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';

const { parseDelivery } = await import(pathToFileURL(path.join(process.cwd(), 'src/offer.js')).href);

test('free returns next to a shipping cost give that cost', () => {
  assert.deepEqual(parseDelivery('Gratis retourneren · € 5,95 verzending'), { shippingEur: 5.95, deliveryDays: null });
  assert.deepEqual(parseDelivery('€ 6,95 bezorging · Gratis retourneren'), { shippingEur: 6.95, deliveryDays: null });
  assert.deepEqual(parseDelivery('Free returns, €7.99 delivery'), { shippingEur: 7.99, deliveryDays: null });
});

test('a returns period gives no delivery days and no shipping', () => {
  assert.deepEqual(parseDelivery('Gratis retourneren binnen 30 dagen'), { shippingEur: null, deliveryDays: null });
  assert.deepEqual(parseDelivery('Bezorging € 3,95, 30 dagen bedenktijd'), { shippingEur: 3.95, deliveryDays: null });
});

test('the old readings still hold', () => {
  assert.deepEqual(parseDelivery('Gratis bezorging · Levering in 1-2 werkdagen'), { shippingEur: 0, deliveryDays: 2 });
  assert.deepEqual(parseDelivery('€ 4,95 bezorging'), { shippingEur: 4.95, deliveryDays: null });
  assert.deepEqual(parseDelivery('Gratis verzending vanaf € 50'), { shippingEur: null, deliveryDays: null });
  assert.deepEqual(parseDelivery('Delivery in 3 days'), { shippingEur: null, deliveryDays: 3 });
});
