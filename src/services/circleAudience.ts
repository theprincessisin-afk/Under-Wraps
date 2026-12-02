import { and, where } from 'firebase/firestore';

const recipientSlots = 8;

export function circleAudienceBounds(recipientUids: string[]) {
  if (recipientUids.length > recipientSlots) throw new Error('This idea has too many recipients for circle-wide sharing.');
  const sorted = [...recipientUids].sort();
  return Object.fromEntries(Array.from({ length: recipientSlots }, (_, index) => [`p${index}`, sorted[index] ?? '~']));
}

export function circleAudienceFilters(uid: string) {
  const field = (index: number) => `audienceBounds.p${index}`;
  const mode = where('audienceMode', '==', 'circle');
  const middle = Array.from({ length: recipientSlots - 1 }, (_, index) =>
    and(mode, where(field(index), '<', uid), where(field(index + 1), '>', uid)));
  return [
    and(mode, where(field(0), '>', uid)),
    ...middle,
    and(mode, where(field(recipientSlots - 1), '<', uid)),
  ];
}
