import { parse, type DefaultTreeAdapterTypes } from 'parse5';
import { FIELD_LIMITS, productUrl } from '../types/domain';

export interface ProductMetadata {
  name?: string;
  photoUrl?: string;
  description?: string;
  suggestedPrice?: string;
  currency?: string;
  retailer?: string;
  productCategory?: string;
  availability?: string;
}

type RecordValue = Record<string, unknown>;
const object = (value: unknown): RecordValue | undefined =>
  value && typeof value === 'object' && !Array.isArray(value) ? value as RecordValue : undefined;
const values = (value: unknown): unknown[] => Array.isArray(value) ? value : value == null ? [] : [value];
const text = (value: unknown, max: number): string | undefined =>
  typeof value === 'string' ? value.trim().replace(/\s+/g, ' ').slice(0, max) || undefined : undefined;
const schemaType = (value: unknown) => typeof value === 'string' ? value.split(/[/:#]/).at(-1) : undefined;

function offerPrice(value: unknown): string | undefined {
  const raw = typeof value === 'number' ? String(value) : text(value, 40);
  if (!raw || !/^\d+(?:\.\d+)?$/.test(raw) || Number(raw) > FIELD_LIMITS.PRICE_MAX) return undefined;
  return String(Number(raw));
}

function currencyCode(value: unknown): string | undefined {
  return typeof value === 'string' && /^[A-Za-z]{3}$/.test(value.trim()) ? value.trim().toUpperCase() : undefined;
}

function availabilityLabel(value: unknown): string | undefined {
  const labels: Record<string, string> = {
    instock: 'In stock', outofstock: 'Out of stock', soldout: 'Sold out', limitedavailability: 'Limited availability',
    preorder: 'Preorder', presale: 'Presale', backorder: 'Backorder', discontinued: 'Discontinued',
    instoreonly: 'In-store only', onlineonly: 'Online only',
  };
  const key = (schemaType(value) ?? '').toLowerCase().replace(/[\s_-]/g, '');
  return Object.hasOwn(labels, key) ? labels[key] : undefined;
}

function agreed<T extends string>(entries: Array<T | undefined>): T | undefined {
  const present = [...new Set(entries.filter((entry): entry is T => entry !== undefined))];
  return present.length === 1 ? present[0] : undefined;
}

export function parseProductMetadata(html: string, pageUrl: string): ProductMetadata {
  const meta = new Map<string, string>();
  const products: RecordValue[] = [];
  const inspect = (value: unknown, depth = 0) => {
    if (depth > 12) return;
    for (const entry of values(value)) {
      const item = object(entry);
      if (!item) continue;
      if (values(item['@type']).some((type) => schemaType(type) === 'Product')) products.push(item);
      inspect(item['@graph'], depth + 1);
      inspect(item.mainEntity, depth + 1);
    }
  };
  const nodes: DefaultTreeAdapterTypes.Node[] = [parse(html)];
  while (nodes.length) {
    const node = nodes.pop()!;
    if ('tagName' in node) {
      const attr = (key: string) => node.attrs.find((entry) => entry.name === key)?.value;
      if (node.tagName === 'meta') {
        const key = (attr('property') ?? attr('name') ?? attr('itemprop'))?.toLowerCase();
        const content = attr('content');
        if (key && content && !meta.has(key)) meta.set(key, content);
      }
      if (node.tagName === 'script' && attr('type')?.trim().toLowerCase() === 'application/ld+json') {
        const source = node.childNodes.map((child) => 'value' in child ? child.value : '').join('');
        try { inspect(JSON.parse(source)); } catch { /* A bad block does not invalidate other metadata. */ }
      }
    }
    if ('childNodes' in node) {
      for (let i = node.childNodes.length - 1; i >= 0; i--) nodes.push(node.childNodes[i]);
    }
  }

  const matching = products.filter((item) => typeof item.url === 'string' && productUrl(item.url, pageUrl) === pageUrl);
  const product = matching.length === 1 ? matching[0] : products.length === 1 ? products[0] : undefined;
  const offers = values(product?.offers).map(object).filter((offer): offer is RecordValue => offer !== undefined);
  const pairs = offers.map((offer) => {
    // AggregateOffer lowPrice is a range boundary, not the product's price.
    const amount = offerPrice(offer.price);
    const currency = currencyCode(offer.priceCurrency);
    return amount !== undefined && currency ? `${amount} ${currency}` : undefined;
  });
  const structuredPair = pairs.length && pairs.every((pair) => pair !== undefined) ? agreed(pairs) : undefined;
  const taggedPrice = offerPrice(meta.get('product:price:amount') ?? meta.get('og:price:amount'));
  const taggedCurrency = currencyCode(meta.get('product:price:currency') ?? meta.get('og:price:currency'));
  const taggedPair = taggedPrice !== undefined && taggedCurrency ? `${taggedPrice} ${taggedCurrency}` : undefined;
  const conflictingOffers = pairs.length > 1 && !structuredPair;
  const pair = conflictingOffers ? undefined : agreed([structuredPair, taggedPair]);
  const [suggestedPrice, pairedCurrency] = pair?.split(' ') ?? [];
  const currency = pairedCurrency ?? agreed([...offers.map((offer) => currencyCode(offer.priceCurrency)), taggedCurrency]);
  const image = [...values(product?.image), meta.get('og:image:secure_url'), meta.get('og:image'), meta.get('twitter:image')]
    .map((entry) => typeof entry === 'string' ? entry : object(entry)?.contentUrl ?? object(entry)?.url)
    .find((entry): entry is string => typeof entry === 'string' && productUrl(entry, pageUrl) !== undefined);
  const seller = agreed(offers.map((offer) => text(object(offer.seller)?.name, 120)));
  return {
    name: text(product?.name, 200) ?? text(meta.get('og:title') ?? meta.get('twitter:title'), 200),
    photoUrl: image ? productUrl(image, pageUrl) : undefined,
    description: text(product?.description, 2000) ?? text(meta.get('og:description') ?? meta.get('description'), 2000),
    retailer: seller ?? text(meta.get('og:site_name'), 120),
    productCategory: text(product?.category, 120) ?? text(meta.get('product:category'), 120),
    availability: agreed([...offers.map((offer) => availabilityLabel(offer.availability)), availabilityLabel(meta.get('product:availability'))]),
    suggestedPrice,
    currency,
  };
}

export async function fetchProductMetadata(url: string, signal: AbortSignal): Promise<ProductMetadata> {
  const host = new URL(url).hostname.toLowerCase().replace(/\.$/, '');
  if (!host.includes('.') || /^\d+(?:\.\d+){3}$/.test(host) || host.includes(':')
    || /\.(?:localhost|local|internal|test|lan)$/.test(host)) {
    throw new Error('Automatic lookup is available for public retailer domains.');
  }
  const response = await fetch(url, {
    signal: AbortSignal.any([signal, AbortSignal.timeout(6500)]),
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
    redirect: 'error',
  });
  const contentType = response.headers.get('content-type') ?? '';
  if (!response.ok || !response.body || !/^(?:text\/html|application\/xhtml\+xml)\b/i.test(contentType)) {
    throw new Error('The retailer did not provide a readable page.');
  }
  const reader = response.body.getReader();
  const decode = new TextDecoder();
  let html = '';
  let bytes = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > 1_500_000) throw new Error('Product page exceeds the extraction limit.');
      html += decode.decode(value, { stream: true });
    }
    html += decode.decode();
  } finally {
    await reader.cancel().catch(() => {});
  }
  return parseProductMetadata(html, url);
}
