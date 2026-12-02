import { computeShoppingItemTotal, getManualEquivalent, sanitizeExternalUrl, type ShoppingItem } from './domain';

export interface BudgetInput {
  label: string;
  scope: 'collection' | 'person' | 'group';
  amount: number;
  currency: string;
  collectionId?: string;
  personId?: string;
  groupPersonIds?: string[];
}
export interface Budget extends BudgetInput { id: string; ownerId: string }

type BudgetShoppingItem = Pick<ShoppingItem, 'recipientIds' | 'collectionIds' | 'archived' | 'currency'
  | 'purchased' | 'recipientAllocations' | 'manualEquivalentPrice' | 'manualEquivalentCurrency'
  | 'personalContribution' | 'unitPrice' | 'quantity' | 'isSharedGift'>;

export function spendingAgainst(budget: BudgetInput, items: BudgetShoppingItem[]) {
  let purchased = 0;
  let planned = 0;
  let unknown = 0;
  for (const item of items) {
    if (item.archived) continue;
    const recipients = budget.scope === 'person' ? [budget.personId] : budget.groupPersonIds ?? [];
    const matching = [...new Set(item.recipientIds)].filter((id) => recipients.includes(id));
    if (budget.scope === 'collection' ? !budget.collectionId || !item.collectionIds.includes(budget.collectionId) : !matching.length) continue;
    const wholeItem = budget.scope === 'collection' || matching.length === new Set(item.recipientIds).size;
    let amount: number | null;
    if (wholeItem) {
      amount = getManualEquivalent(item, budget.currency) ?? (item.currency === budget.currency ? computeShoppingItemTotal(item) : null);
    } else {
      const allocations = matching.map((id) => item.recipientAllocations?.[id]);
      amount = item.currency !== budget.currency || allocations.some((value) => value == null || !Number.isFinite(value) || value < 0)
        ? null
        : allocations.reduce<number>((sum, value) => sum + (value ?? 0), 0);
    }
    if (amount === null) unknown += 1;
    else if (item.purchased) purchased += amount;
    else planned += amount;
  }
  return { purchased, planned, unknown };
}

export function nextAnnualDate(value: string, after: Date): string | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return null;
  const [, year, month, day] = match.map(Number);
  if (month < 1 || month > 12 || day < 1 || day > new Date(2000, month, 0).getDate()) return null;
  const dateFor = (target: number) => new Date(target, month - 1, Math.min(day, new Date(target, month, 0).getDate()));
  const today = new Date(after.getFullYear(), after.getMonth(), after.getDate());
  let next = dateFor(Math.max(year, today.getFullYear()));
  if (next < today) next = dateFor(next.getFullYear() + 1);
  return [next.getFullYear(), next.getMonth() + 1, next.getDate()].map((part) => String(part).padStart(2, '0')).join('-');
}

export function extractProductLink(raw: string) {
  const url = sanitizeExternalUrl(raw);
  if (!url || url.length > 2000) return null;
  const parsed = new URL(url);
  if (parsed.username || parsed.password) return null;
  const retailer = parsed.hostname.replace(/^www\./i, '');
  const segment = parsed.pathname.split('/').filter(Boolean).at(-1) ?? '';
  let decoded = segment;
  try { decoded = decodeURIComponent(segment); } catch { /* Preserve a malformed escape as text. */ }
  const slug = decoded.replace(/\.(html?|aspx|php)$/i, '').replace(/[-_]+/g, ' ').trim();
  const title = /\p{L}/u.test(slug) && !/^(product|item|products|shop|buy)$/i.test(slug)
    ? slug[0].toUpperCase() + slug.slice(1) : '';
  return { url, retailer: retailer.slice(0, 120), title: title.slice(0, 200) };
}
