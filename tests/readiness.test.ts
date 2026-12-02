import { test } from 'node:test';
import assert from 'node:assert/strict';
import { matchesSearch } from '../src/types/search';
import { readSharingLink } from '../src/types/sharingLinks';
import { circleAudienceBounds } from '../src/services/circleAudience';

test('workspace search matches multiple words across fields with accented spelling', () => {
  assert.equal(matchesSearch('noel Alex', 'Noël shopping', 'for Alex'), true);
  assert.equal(matchesSearch('noel Jamie', 'Noël shopping', 'for Alex'), false);
  assert.equal(matchesSearch('  ', 'Name'), true);
});

test('shared links parse only a valid typed identifier', () => {
  assert.deepEqual(readSharingLink(new URL('https://example.invalid/?invite=invite_safe')), { kind: 'invite', id: 'invite_safe' });
  assert.equal(readSharingLink(new URL('https://example.invalid/?wishlist=owner%2Fprivate')), null);
  assert.equal(readSharingLink(new URL('https://example.invalid/?request=' + 'a'.repeat(129))), null);
});

test('audience bounds sort exact exclusions and pad unused positions', () => {
  assert.deepEqual(circleAudienceBounds(['anna', 'Alex']), { p0: 'Alex', p1: 'anna', p2: '~', p3: '~', p4: '~', p5: '~', p6: '~', p7: '~' });
  assert.throws(() => circleAudienceBounds(Array.from({ length: 9 }, (_, i) => String(i))));
});
