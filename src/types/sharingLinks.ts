import { FIELD_LIMITS } from './domain';

export type SharingEntry =
  | { kind: 'invite' | 'request' | 'wishlist'; id: string }
  | { kind: 'personPlan' | 'openPlan'; id: string }
  | { kind: 'invitations' | 'circles' | 'myWishlist' };

function validId(value: string | null): value is string {
  return Boolean(value && value.length <= FIELD_LIMITS.ID_MAX && FIELD_LIMITS.ID_PATTERN.test(value));
}

export function readSharingLink(url: URL): SharingEntry | null {
  for (const kind of ['invite', 'request', 'wishlist'] as const) {
    const id = url.searchParams.get(kind);
    if (validId(id)) return { kind, id };
  }
  return null;
}

export function sharingLink(kind: 'invite' | 'request' | 'wishlist', id: string): string {
  const url = new URL(window.location.pathname, window.location.origin);
  url.searchParams.set(kind, id);
  return url.href;
}
