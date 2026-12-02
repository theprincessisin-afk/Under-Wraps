import { test } from 'node:test';
import assert from 'node:assert/strict';
import { computeShoppingItemTotal, summarizeShoppingCosts } from '../src/types/domain';

const row = { quantity: 3, unitPrice: 20, currency: 'NZD', purchased: false, isSharedGift: false };

test('unit price, shared gift and total personal contribution use independent quantity rules', () => {
  assert.equal(computeShoppingItemTotal(row), 60);
  assert.equal(computeShoppingItemTotal({ ...row, isSharedGift: true }), 20);
  assert.equal(computeShoppingItemTotal({ ...row, personalContribution: 12 }), 12);
  assert.equal(computeShoppingItemTotal({ ...row, personalContribution: 0 }), 0);
});

test('unknown and invalid prices remain unknown while zero stays priced', () => {
  for (const unitPrice of [null, undefined, NaN, Infinity, -1]) {
    assert.equal(computeShoppingItemTotal({ ...row, unitPrice }), null);
  }
  assert.equal(computeShoppingItemTotal({ ...row, unitPrice: 0 }), 0);
  const [[, totals]] = summarizeShoppingCosts([{ ...row, unitPrice: null }], 'NZD');
  assert.deepEqual(totals, { total: null, purchased: null, outstanding: null, unpricedCount: 1 });
});

test('totals keep currencies apart unless a manual equivalent names the requested currency', () => {
  const foreign = { ...row, currency: 'USD', purchased: true, manualEquivalentPrice: 100 };
  const tagged = { ...foreign, manualEquivalentCurrency: 'NZD' };
  const totals = new Map(summarizeShoppingCosts([row, foreign, tagged], 'NZD'));
  assert.equal(totals.get('NZD')?.total, 160);
  assert.equal(totals.get('NZD')?.purchased, 100);
  assert.equal(totals.get('NZD')?.outstanding, 60);
  assert.equal(totals.get('USD')?.total, 60);
  const changed = new Map(summarizeShoppingCosts([row, tagged], 'AUD'));
  assert.equal(changed.get('USD')?.total, 60);
  assert.equal(changed.has('AUD'), false);
});
