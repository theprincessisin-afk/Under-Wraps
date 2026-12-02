import { test } from 'node:test';
import assert from 'node:assert/strict';
import { extractProductLink, nextAnnualDate, spendingAgainst } from '../src/types/planning';

const item = {
  recipientIds: ['one', 'two'], collectionIds: ['event'], isSharedGift: true, quantity: 7,
  unitPrice: 40, currency: 'NZD', purchased: true, archived: false, recipientAllocations: { one: 15, two: 25 },
};

test('event and group budgets count a shared gift once, while person budgets use explicit allocations', () => {
  const base = { label: 'Test', amount: 100, currency: 'NZD' };
  assert.deepEqual(spendingAgainst({ ...base, scope: 'collection', collectionId: 'event' }, [item]), { purchased: 40, planned: 0, unknown: 0 });
  assert.deepEqual(spendingAgainst({ ...base, scope: 'group', groupPersonIds: ['one', 'two'] }, [item]), { purchased: 40, planned: 0, unknown: 0 });
  assert.deepEqual(spendingAgainst({ ...base, scope: 'person', personId: 'one' }, [item]), { purchased: 15, planned: 0, unknown: 0 });
  assert.equal(spendingAgainst({ ...base, scope: 'person', personId: 'two' }, [{ ...item, recipientAllocations: { one: 15 } }]).unknown, 1);
  assert.equal(spendingAgainst({ ...base, currency: 'USD', scope: 'person', personId: 'one' }, [item]).unknown, 1);
});

test('annual dates roll forward and clamp leap day in ordinary years', () => {
  assert.equal(nextAnnualDate('2024-02-29', new Date(2025, 0, 1)), '2025-02-28');
  assert.equal(nextAnnualDate('2024-02-29', new Date(2028, 1, 28)), '2028-02-29');
  assert.equal(nextAnnualDate('2026-12-25', new Date(2026, 11, 26)), '2027-12-25');
  assert.equal(nextAnnualDate('2026-04-31', new Date()), null);
});

test('URL extraction uses only safe URL details and never invents a price or product name', () => {
  assert.deepEqual(extractProductLink('https://www.example.invalid/p/festive-mug.html'), {
    url: 'https://www.example.invalid/p/festive-mug.html', retailer: 'example.invalid', title: 'Festive mug',
  });
  assert.equal(extractProductLink('https://example.invalid/p/12345')?.title, '');
  assert.equal(extractProductLink('javascript:alert(1)'), null);
  assert.equal(extractProductLink('https://account:password@example.invalid'), null);
});
