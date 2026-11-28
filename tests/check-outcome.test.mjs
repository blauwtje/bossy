import test from 'node:test';
import assert from 'node:assert/strict';
import { checkOutcome } from './check-outcome.mjs';

test('checkOutcome throws when a check records two results', () => {
  const check = (report) => {
    report.result('PASS', 'one', 'a');
    report.result('PASS', 'two', 'b');
  };
  assert.throws(() => checkOutcome(check, {}), { message: 'checkOutcome expected 1 result, got 2' });
});

test('checkOutcome throws when a check records no result', () => {
  assert.throws(() => checkOutcome(() => {}, {}), { message: 'checkOutcome expected 1 result, got 0' });
});
