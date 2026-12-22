import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {
  buildShopifyCsvExport,
  getPublicShopifyStatus,
  getShopifyConfig,
  isValidShopifyDomain,
  mapShopifyProductNode,
  normalizeShopifyDomain,
  verifyShopifyWebhookHmac,
} from './shopify.js';

test('normalizeShopifyDomain and isValidShopifyDomain strictly validate myshopify domains', () => {
  assert.equal(normalizeShopifyDomain('https://J2-Posters.myshopify.com/'), 'j2-posters.myshopify.com');
  assert.equal(isValidShopifyDomain('j2-posters.myshopify.com'), true);
  assert.equal(isValidShopifyDomain('https://j2-posters.myshopify.com'), true);
  assert.equal(isValidShopifyDomain('evil.com/path?x=myshopify.com'), false);
  assert.equal(isValidShopifyDomain('localhost:3000'), false);
  assert.equal(isValidShopifyDomain(''), false);
});

test('getShopifyConfig never exposes secrets in public status', () => {
  const config = getShopifyConfig({
    SHOPIFY_STORE_DOMAIN: 'j2-posters.myshopify.com',
    SHOPIFY_STOREFRONT_PRIVATE_TOKEN: 'shpat_secret_123',
    SHOPIFY_ADMIN_ACCESS_TOKEN: 'shpca_secret_456',
    SHOPIFY_WEBHOOK_SECRET: 'whsec_789',
    SHOPIFY_API_VERSION: '2025-01',
  });
  assert.equal(config.storefrontConfigured, true);
  assert.equal(config.adminConfigured, true);
  const pub = getPublicShopifyStatus(config);
  assert.equal(pub.configured, true);
  assert.equal(pub.storeDomain, 'j2-posters.myshopify.com');
  assert.equal(pub.accountUrl, 'https://j2-posters.myshopify.com/account');
  assert.equal(pub.bulkDiscountRate, 0.2);
  assert.equal(pub.bulkDiscountMinQty, 2);
  const serialized = JSON.stringify(pub);
  assert.equal(serialized.includes('shpat_secret_123'), false);
  assert.equal(serialized.includes('shpca_secret_456'), false);
  assert.equal(serialized.includes('whsec_789'), false);
});

test('verifyShopifyWebhookHmac validates authentic HMAC-SHA256 signatures and rejects tampered payloads', () => {
  const secret = 'test-webhook-secret';
  const payload = Buffer.from(JSON.stringify({ id: 12345, financial_status: 'paid' }), 'utf8');
  const validSig = crypto.createHmac('sha256', secret).update(payload).digest('base64');

  assert.equal(verifyShopifyWebhookHmac(payload, validSig, secret), true);
  assert.equal(verifyShopifyWebhookHmac(payload, 'invalid-signature', secret), false);
  assert.equal(
    verifyShopifyWebhookHmac(Buffer.from('{"id":99999}', 'utf8'), validSig, secret),
    false
  );
  assert.equal(verifyShopifyWebhookHmac(payload, validSig, ''), false);
});

test('mapShopifyProductNode transforms GraphQL product node cleanly', () => {
  const mapped = mapShopifyProductNode({
    id: 'gid://shopify/Product/1',
    handle: 'la-pantera-2027',
    title: 'La Pantera 2027',
    description: 'Edición 32x45',
    vendor: 'La Pantera',
    productType: 'Poster',
    tags: ['poster', '2027'],
    availableForSale: true,
    featuredImage: { url: 'https://cdn.shopify.com/test.jpg' },
    variants: {
      nodes: [
        {
          id: 'gid://shopify/ProductVariant/99',
          availableForSale: true,
          quantityAvailable: 14,
          price: { amount: '10.00', currencyCode: 'EUR' },
        },
      ],
    },
  });

  assert.equal(mapped.shopifyProductId, 'gid://shopify/Product/1');
  assert.equal(mapped.shopifyVariantId, 'gid://shopify/ProductVariant/99');
  assert.equal(mapped.shopifyHandle, 'la-pantera-2027');
  assert.equal(mapped.price, 10);
  assert.equal(mapped.stock, 14);
  assert.equal(mapped.available, true);
});

test('buildShopifyCsvExport escapes quotes, HTML, and neutralizes formula injection', () => {
  const csv = buildShopifyCsvExport(
    [
      {
        id: 'p1',
        name: '=HYPERLINK("evil") Poster',
        slug: 'test-poster',
        artistName: 'Yung Beef',
        description: '<script>alert(1)</script>',
        price: 10,
        image: '/src/assets/images/test.jpg',
        size: '32 × 45 cm',
        stock: 15,
        available: true,
      },
    ],
    'https://j2posters.example'
  );

  assert.ok(csv.includes("'=HYPERLINK(\"\"evil\"\") Poster"));
  assert.ok(csv.includes('&lt;script&gt;alert(1)&lt;/script&gt;'));
  assert.ok(csv.includes('https://j2posters.example/src/assets/images/test.jpg'));
  assert.ok(csv.includes('20-off-2plus'));
});
