import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {
  buildShopifyCsvExport,
  buildStorefrontGraphqlUrl,
  extractShopifyCartDiscount,
  getPublicShopifyStatus,
  getShopifyConfig,
  getWelcomeDiscountConfig,
  isValidShopifyCartGid,
  isValidShopifyDomain,
  isValidShopifyVariantGid,
  mapShopifyProductNode,
  normalizePromoCode,
  normalizeShopifyDomain,
  sanitizeBuyerIdentity,
  sanitizeBuyerIp,
  sanitizeCartLines,
  sanitizeEmailForShopify,
  sanitizeEnvValue,
  verifyShopifyWebhookHmac,
} from './shopify.js';

test('normalizeShopifyDomain and isValidShopifyDomain strictly validate myshopify domains', () => {
  assert.equal(normalizeShopifyDomain('https://J2-Posters.myshopify.com/'), 'j2-posters.myshopify.com');
  assert.equal(normalizeShopifyDomain(' "https://j2-posters.myshopify.com/admin/products" \n'), 'j2-posters.myshopify.com');
  assert.equal(isValidShopifyDomain('j2-posters.myshopify.com'), true);
  assert.equal(isValidShopifyDomain('https://j2-posters.myshopify.com'), true);
  assert.equal(isValidShopifyDomain('evil.com/path?x=myshopify.com'), false);
  assert.equal(isValidShopifyDomain('localhost:3000'), false);
  assert.equal(isValidShopifyDomain(''), false);
});

test('sanitizeEnvValue and buildStorefrontGraphqlUrl strip whitespace and quotes cleanly', () => {
  assert.equal(sanitizeEnvValue(' "shpat_abc 123\n" '), 'shpat_abc123');
  assert.equal(sanitizeEnvValue("'2025-01'"), '2025-01');
  assert.equal(
    buildStorefrontGraphqlUrl(' https://r4ham0-xw.myshopify.com/ ', ' 2025-01 '),
    'https://r4ham0-xw.myshopify.com/api/2025-01/graphql.json'
  );
  assert.throws(() => buildStorefrontGraphqlUrl('not-a-shopify-domain.com', '2025-01'));
});

test('GID validators and cart line sanitizer enforce real Shopify GID formats', () => {
  assert.equal(isValidShopifyVariantGid('gid://shopify/ProductVariant/123456789'), true);
  assert.equal(isValidShopifyVariantGid('local-poster-1'), false);
  assert.equal(isValidShopifyVariantGid('gid://shopify/Product/123456789'), false);
  assert.equal(isValidShopifyVariantGid(''), false);

  assert.equal(isValidShopifyCartGid('gid://shopify/Cart/Z2NwLWV1cm9wZS13ZXN0MTowMUpYQ1E?key=abc'), true);
  assert.equal(isValidShopifyCartGid('cart-local-1'), false);
  assert.equal(isValidShopifyCartGid(''), false);

  const sanitized = sanitizeCartLines([
    { variantId: 'gid://shopify/ProductVariant/111', quantity: 2, slug: 'poster-a' },
    { merchandiseId: 'gid://shopify/ProductVariant/222', quantity: 1, slug: 'poster-b' },
    { variantId: 'mock-id', quantity: 1, slug: 'poster-mock' },
  ]);
  assert.deepEqual(sanitized.valid, [
    { merchandiseId: 'gid://shopify/ProductVariant/111', quantity: 2 },
    { merchandiseId: 'gid://shopify/ProductVariant/222', quantity: 1 },
  ]);
  assert.deepEqual(sanitized.invalidSlugs, ['poster-mock']);
});

test('sanitizeEmailForShopify, sanitizeBuyerIdentity, and sanitizeBuyerIp avoid invalid patterns', () => {
  assert.equal(sanitizeEmailForShopify(''), undefined);
  assert.equal(sanitizeEmailForShopify('   '), undefined);
  assert.equal(sanitizeEmailForShopify('not-an-email'), undefined);
  assert.equal(sanitizeEmailForShopify(' user@example.com '), 'user@example.com');

  assert.deepEqual(sanitizeBuyerIdentity({ email: '', customerAccessToken: '' }), {});
  assert.deepEqual(sanitizeBuyerIdentity({ email: 'buyer@shop.com' }), { email: 'buyer@shop.com' });
  assert.deepEqual(
    sanitizeBuyerIdentity({ email: 'bad', customerAccessToken: 'validtoken123' }),
    { customerAccessToken: 'validtoken123' }
  );

  assert.equal(sanitizeBuyerIp('::ffff:127.0.0.1'), undefined);
  assert.equal(sanitizeBuyerIp('::1'), undefined);
  assert.equal(sanitizeBuyerIp('::ffff:83.45.12.9, 10.0.0.1'), '83.45.12.9');
});

test('getShopifyConfig never exposes secrets in public status', () => {
  const config = getShopifyConfig({
    SHOPIFY_STORE_DOMAIN: ' "https://j2-posters.myshopify.com/" ',
    SHOPIFY_STOREFRONT_PRIVATE_TOKEN: ' shpat_secret_123 \n',
    SHOPIFY_ADMIN_ACCESS_TOKEN: 'shpca_secret_456',
    SHOPIFY_WEBHOOK_SECRET: 'whsec_789',
    SHOPIFY_API_VERSION: ' 2025-01 ',
  });
  assert.equal(config.storefrontConfigured, true);
  assert.equal(config.storefrontPrivateToken, 'shpat_secret_123');
  assert.equal(config.adminConfigured, true);
  const pub = getPublicShopifyStatus(config);
  assert.equal(pub.configured, true);
  assert.equal(pub.storeDomain, 'j2-posters.myshopify.com');
  assert.equal(pub.apiVersion, '2025-01');
  assert.equal(pub.accountUrl, 'https://j2-posters.myshopify.com/account');
  assert.equal(pub.promoEnabled, true);
  assert.equal('bulkDiscountRate' in pub, false);
  assert.equal('bulkDiscountMinQty' in pub, false);
  const serialized = JSON.stringify(pub);
  assert.equal(serialized.includes('shpat_secret_123'), false);
  assert.equal(serialized.includes('shpca_secret_456'), false);
  assert.equal(serialized.includes('whsec_789'), false);
});

test('promo code helpers normalize codes and extract real Shopify cart discounts', () => {
  assert.equal(normalizePromoCode(' bienvenido 20 '), 'BIENVENIDO20');
  assert.equal(getWelcomeDiscountConfig({ WELCOME_DISCOUNT_CODE: 'hola20', WELCOME_DISCOUNT_RATE: '0.2' }).code, 'HOLA20');
  assert.equal(getWelcomeDiscountConfig({}).code, 'BIENVENIDO20');

  const extracted = extractShopifyCartDiscount({
    id: 'gid://shopify/Cart/abc',
    checkoutUrl: 'https://r4ham0-xw.myshopify.com/cart/c/abc',
    totalQuantity: 2,
    discountCodes: [{ code: 'BIENVENIDO20', applicable: true }, { code: 'BADCODE', applicable: false }],
    discountAllocations: [{ discountedAmount: { amount: '4.00', currencyCode: 'EUR' } }],
    cost: {
      subtotalAmount: { amount: '20.00', currencyCode: 'EUR' },
      totalAmount: { amount: '16.00', currencyCode: 'EUR' },
    },
  });
  assert.equal(extracted.discountAmount, 4);
  assert.equal(extracted.subtotalAmount, 20);
  assert.equal(extracted.totalAmount, 16);
  assert.deepEqual(extracted.applicableCodes, ['BIENVENIDO20']);
  assert.deepEqual(extracted.rejectedCodes, ['BADCODE']);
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
  assert.equal(csv.includes('20-off-2plus'), false);
});
