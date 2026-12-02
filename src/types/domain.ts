import type { Timestamp } from 'firebase/firestore';

export type AppTheme = 'christmas' | 'everyday';
export type PersonProfileType = 'registered' | 'dependant' | 'placeholder';
export type CollectionType = 'christmas' | 'birthday' | 'occasion' | 'secret_santa' | 'other';
export type GiftStatus = 'idea' | 'claimed' | 'purchased';
export type GiftVisibility = 'private' | 'circle' | 'group';

export const CURRENCIES = [
  { code: 'NZD', symbol: 'NZ$', label: 'NZD — New Zealand Dollar' },
  { code: 'AUD', symbol: 'A$', label: 'AUD — Australian Dollar' },
  { code: 'USD', symbol: 'US$', label: 'USD — US Dollar' },
  { code: 'GBP', symbol: '£', label: 'GBP — British Pound' },
  { code: 'EUR', symbol: '€', label: 'EUR — Euro' },
  { code: 'CAD', symbol: 'CA$', label: 'CAD — Canadian Dollar' },
] as const;

export const DEFAULT_GIFT_CATEGORIES = [
  'Stocking fillers',
  'Books & stationery',
  'Home & kitchen',
  'Clothing & accessories',
  'Tech & audio',
  'Toys & games',
  'Experiences',
  'Food & drink',
  'Handmade',
] as const;

export const AVATAR_PALETTE = [
  '#1F4D3B',
  '#9B2D3D',
  '#8C6A2E',
  '#4A6B5D',
  '#6E4E5E',
  '#3B596A',
] as const;

/** Verbatim boundary constants synced with firebase-blueprint.json and firestore.rules */
export const FIELD_LIMITS = {
  ID_MAX: 128,
  ID_PATTERN: /^[a-zA-Z0-9_-]+$/,
  DISPLAY_NAME_MAX: 120,
  EMAIL_MAX: 254,
  URL_MAX: 2000,
  RELATIONSHIP_MAX: 80,
  NOTES_MAX: 4000,
  GIFT_NAME_MAX: 200,
  DESCRIPTION_MAX: 2000,
  RETAILER_MAX: 120,
  BRANCH_MAX: 120,
  QUANTITY_MIN: 1,
  QUANTITY_MAX: 999,
  PRICE_MAX: 1000000,
  RECIPIENTS_MAX: 20,
  COLLECTIONS_MAX: 20,
  CATEGORIES_MAX: 10,
  COLLECTION_PEOPLE_MAX: 50,
} as const;

export interface NotificationSettings {
  invitations: boolean;
  accessRequests: boolean;
  placeholderRegistered: boolean;
  jointPurchases: boolean;
  wishlistRemoved: boolean;
  replies: boolean;
  birthdays: boolean;
}

export interface UserProfile {
  uid: string;
  displayName: string;
  email?: string | null;
  photoUrl?: string | null;
  birthday?: string | null;
  preferredCurrency: string;
  theme: AppTheme;
  notificationSettings?: NotificationSettings | null;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface PersonReferenceInfo {
  sizes?: string;
  interests?: string;
  preferences?: string;
  existingPossessions?: string;
}

export interface PersonProfile {
  id: string;
  ownerId: string;
  name: string;
  profileType: PersonProfileType;
  linkedUserId?: string | null;
  email?: string | null;
  birthday?: string | null;
  relationship?: string | null;
  avatarColor?: string | null;
  avatarUrl?: string | null;
  associatedAdultIds?: string[] | null;
  circleId?: string | null;
  referenceInfo?: PersonReferenceInfo | null;
  privateNotes?: string | null;
  mergedIntoPersonId?: string | null;
  onRadar: boolean;
  archived: boolean;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface EventCollection {
  id: string;
  ownerId: string;
  name: string;
  type: CollectionType;
  eventDate?: string | null;
  isRecurring: boolean;
  archived: boolean;
  personIds: string[];
  sharingGroupId?: string | null;
  notes?: string | null;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface GiftIdea {
  planCircleId?: string;
  id: string;
  ownerId: string;
  createdByUid: string;
  name: string;
  description?: string | null;
  photoUrl?: string | null;
  url?: string | null;
  isInbox: boolean;
  recipientIds: string[];
  recipientUserIds: string[];
  collectionIds: string[];
  categories: string[];
  productCategory?: string | null;
  availability?: string | null;
  suggestedPrice?: number | null;
  currency: string;
  retailer?: string | null;
  branch?: string | null;
  notes?: string | null;
  quantity: number;
  isSharedGift: boolean;
  status: GiftStatus;
  visibility: GiftVisibility;
  circleId?: string | null;
  isWishlistItem: boolean;
  archived: boolean;
  carriedForwardFromId?: string | null;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface RecipientAllocation {
  personId: string;
  amount: number;
}

export interface ShoppingItem {
  id: string;
  ownerId: string;
  giftId?: string | null;
  giftOwnerId?: string | null;
  name: string;
  recipientIds: string[];
  collectionIds: string[];
  categories: string[];
  quantity: number;
  isSharedGift: boolean;
  unitPrice?: number | null;
  personalContribution?: number | null;
  currency: string;
  manualEquivalentPrice?: number | null;
  manualEquivalentCurrency?: string | null;
  retailer?: string | null;
  branch?: string | null;
  url?: string | null;
  photoUrl?: string | null;
  notes?: string | null;
  purchased: boolean;
  wrapped: boolean;
  isJointPurchase: boolean;
  sourceWishlistRemoved: boolean;
  allocations?: RecipientAllocation[] | null;
  recipientAllocations?: Record<string, number>;
  archived: boolean;
  purchasedAt?: Timestamp | null;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export function productUrl(raw: string, base?: string): string | undefined {
  if (!raw.trim() || raw.length > FIELD_LIMITS.URL_MAX) return undefined;
  try {
    const url = new URL(raw.trim(), base);
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) return undefined;
    return url.href.length <= FIELD_LIMITS.URL_MAX ? url.href : undefined;
  } catch {
    return undefined;
  }
}

export function sanitizeExternalUrl(rawUrl?: string | null): string | null {
  if (!rawUrl) return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export function formatMoney(amount: number, currencyCode: string): string {
  const currency = CURRENCIES.find((c) => c.code === currencyCode);
  const symbol = currency ? currency.symbol : `${currencyCode} `;
  return `${symbol}${amount.toFixed(2)}`;
}

export function withShoppingStatuses(gifts: GiftIdea[], items: ShoppingItem[]): GiftIdea[] {
  const statuses = new Map<string, GiftStatus>();
  for (const item of items) {
    if (item.archived || !item.giftId || item.giftOwnerId !== item.ownerId) continue;
    const key = `${item.ownerId}/${item.giftId}`;
    if (item.purchased || !statuses.has(key)) statuses.set(key, item.purchased ? 'purchased' : 'claimed');
  }
  return gifts.map((gift) => ({
    ...gift,
    status: statuses.get(`${gift.ownerId}/${gift.id}`) ?? 'idea',
  }));
}

type ItemPrice = Pick<ShoppingItem, 'personalContribution' | 'unitPrice' | 'quantity' | 'isSharedGift'>;

export function computeShoppingItemTotal(item: ItemPrice): number | null {
  if (item.personalContribution != null) {
    return Number.isFinite(item.personalContribution) && item.personalContribution >= 0
      ? item.personalContribution
      : null;
  }
  if (item.unitPrice == null || !Number.isFinite(item.unitPrice) || item.unitPrice < 0) return null;
  const quantity = item.isSharedGift ? 1 : item.quantity;
  return Number.isInteger(quantity) && quantity > 0 ? item.unitPrice * quantity : null;
}

type ShoppingCost = ItemPrice & Pick<ShoppingItem,
  'currency' | 'purchased' | 'manualEquivalentPrice' | 'manualEquivalentCurrency'
>;

export function getManualEquivalent(item: ShoppingCost, targetCurrency: string): number | null {
  const amount = item.manualEquivalentPrice;
  return item.currency !== targetCurrency && item.manualEquivalentCurrency === targetCurrency
    && amount != null && Number.isFinite(amount) && amount >= 0 ? amount : null;
}

export function summarizeShoppingCosts(items: ShoppingCost[], preferredCurrency: string) {
  const totals = new Map<string, {
    purchased: number | null;
    outstanding: number | null;
    total: number | null;
    unpricedCount: number;
  }>();
  for (const item of items) {
    const equivalent = getManualEquivalent(item, preferredCurrency);
    const currency = equivalent === null ? item.currency : preferredCurrency;
    const amount = equivalent ?? computeShoppingItemTotal(item);
    const stats = totals.get(currency) ?? { purchased: null, outstanding: null, total: null, unpricedCount: 0 };
    if (amount === null) {
      stats.unpricedCount += 1;
    } else {
      const bucket = item.purchased ? 'purchased' : 'outstanding';
      stats[bucket] = (stats[bucket] ?? 0) + amount;
      stats.total = (stats.total ?? 0) + amount;
    }
    totals.set(currency, stats);
  }
  return [...totals];
}

export function makeId(prefix: string): string {
  const cleanPrefix = prefix.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 20) || 'doc';
  const rand =
    typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 16)
      : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
  return `${cleanPrefix}_${rand}`;
}
