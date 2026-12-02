import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseProductMetadata } from '../src/services/productMetadata';
import { productUrl } from '../src/types/domain';

const url = 'https://retailer.example.invalid/item';
const jsonLd = (data: unknown) => `<script type="application/ld+json">${JSON.stringify(data)}</script>`;

test('extracts product JSON-LD and normalizes relative images and availability', () => {
  const product = {
    '@type': ['Thing', 'Product'], name: 'Ceramic mug', image: { url: '/mug.jpg' },
    description: 'Handmade!', category: 'Kitchenware',
    offers: { '@type': 'Offer', price: '0.00', priceCurrency: 'NZD', availability: 'https://schema.org/InStock', seller: { name: 'Mug shop' } },
  };
  assert.deepEqual(parseProductMetadata(jsonLd({ '@graph': [product] }), url), {
    name: 'Ceramic mug', photoUrl: 'https://retailer.example.invalid/mug.jpg', description: 'Handmade!',
    suggestedPrice: '0', currency: 'NZD', retailer: 'Mug shop', productCategory: 'Kitchenware', availability: 'In stock',
  });
});

test('reads Open Graph metadata when JSON-LD is absent or malformed', () => {
  const html = `<script type="application/ld+json">{broken</script>
    <meta property="og:title" content="Cup &amp; saucer">
    <meta property="og:site_name" content="Test shop">
    <meta property="product:price:currency" content="USD">
    <meta property="product:price:amount" content="19.50">
    <meta property="og:image" content="javascript:alert(1)">`;
  const fields = parseProductMetadata(html, url);
  assert.equal(fields.name, 'Cup & saucer');
  assert.equal(fields.retailer, 'Test shop');
  assert.equal(fields.suggestedPrice, '19.5');
  assert.equal(fields.currency, 'USD');
  assert.equal(fields.photoUrl, undefined);
  assert.equal(fields.availability, undefined);
});

test('does not choose between variants, currencies or aggregate-price ranges', () => {
  const result = parseProductMetadata(jsonLd({
    '@type': 'Product', offers: [{ price: 10, priceCurrency: 'NZD' }, { price: 20, priceCurrency: 'USD' }],
  }), url);
  assert.equal(result.suggestedPrice, undefined);
  assert.equal(result.currency, undefined);
  const aggregate = parseProductMetadata(jsonLd({
    '@type': 'Product', offers: { '@type': 'AggregateOffer', lowPrice: 10, highPrice: 20, priceCurrency: 'NZD' },
  }), url);
  assert.equal(aggregate.suggestedPrice, undefined);
  assert.equal(parseProductMetadata(jsonLd({ '@type': 'Product', offers: { price: 12 } }), url).suggestedPrice, undefined);
  assert.equal(productUrl('https://user:password@example.invalid'), undefined);
});
