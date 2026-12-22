import crypto from 'node:crypto';

export interface ShopifyConfig {
  storeDomain: string;
  apiVersion: string;
  storefrontPrivateToken: string;
  storefrontPublicToken: string;
  adminAccessToken: string;
  webhookSecret: string;
  accountUrl: string;
  storefrontConfigured: boolean;
  adminConfigured: boolean;
  configured: boolean;
}

export interface ShopifyProductVariantNode {
  id: string;
  title?: string;
  availableForSale?: boolean;
  quantityAvailable?: number | null;
  price?: { amount: string; currencyCode: string };
}

export interface ShopifyProductNode {
  id: string;
  handle: string;
  title: string;
  description?: string;
  vendor?: string;
  productType?: string;
  tags?: string[];
  availableForSale?: boolean;
  featuredImage?: { url: string; altText?: string | null } | null;
  variants?: { nodes?: ShopifyProductVariantNode[] };
}

export interface MappedShopifyProduct {
  shopifyProductId: string;
  shopifyVariantId: string;
  shopifyHandle: string;
  title: string;
  description: string;
  artistName: string;
  category: string;
  tags: string[];
  price: number;
  image: string;
  stock: number;
  available: boolean;
}

export interface SyncProductInput {
  id: string;
  name: string;
  slug: string;
  artistName: string;
  creatorHandle?: string;
  category?: string;
  tags?: string[];
  description?: string;
  price: number;
  image: string;
  size: string;
  stock: number;
  available: boolean;
}

const MYSHOPIFY_DOMAIN_RE = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.myshopify\.com$/i;
const API_VERSION_RE = /^20\d{2}-(?:01|04|07|10)$/;
const VARIANT_GID_RE = /^gid:\/\/shopify\/ProductVariant\/\d+$/;
const CART_GID_RE = /^gid:\/\/shopify\/Cart\/[^\s]+$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function sanitizeEnvValue(raw: string | undefined): string {
  if (!raw) return '';
  let value = raw.trim();
  // Strip accidental surrounding single or double quotes from env dashboards
  if (
    (value.startsWith('"') && value.endsWith('"')) ||
    (value.startsWith("'") && value.endsWith("'"))
  ) {
    value = value.slice(1, -1).trim();
  }
  return value.replace(/\s+/g, '');
}

export function normalizeShopifyDomain(raw: string | undefined): string {
  if (!raw) return '';
  let value = sanitizeEnvValue(raw).toLowerCase();
  value = value.replace(/^https?:\/\//i, '');
  // Drop any path, query, or hash appended after the hostname
  value = value.split(/[/?#]/)[0] || '';
  value = value.replace(/\/+$/, '');
  return value;
}

export function isValidShopifyDomain(raw: string | undefined): boolean {
  const domain = normalizeShopifyDomain(raw);
  return MYSHOPIFY_DOMAIN_RE.test(domain);
}

export function isValidShopifyVariantGid(raw: unknown): raw is string {
  return typeof raw === 'string' && VARIANT_GID_RE.test(raw.trim());
}

export function isValidShopifyCartGid(raw: unknown): raw is string {
  return typeof raw === 'string' && CART_GID_RE.test(raw.trim());
}

export function sanitizeEmailForShopify(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const cleaned = raw.trim();
  if (!cleaned || cleaned.length > 160 || !EMAIL_RE.test(cleaned)) {
    return undefined;
  }
  return cleaned;
}

export function sanitizeBuyerIdentity(opts: {
  email?: unknown;
  customerAccessToken?: unknown;
}): Record<string, string> {
  const identity: Record<string, string> = {};
  const email = sanitizeEmailForShopify(opts.email);
  if (email) {
    identity.email = email;
  }
  if (typeof opts.customerAccessToken === 'string') {
    const token = opts.customerAccessToken.trim();
    if (token.length >= 8 && token.length <= 512 && !/\s/.test(token)) {
      identity.customerAccessToken = token;
    }
  }
  return identity;
}

export function sanitizeCartLines(
  rawLines: unknown
): { valid: Array<{ merchandiseId: string; quantity: number }>; invalidSlugs: string[] } {
  if (!Array.isArray(rawLines)) {
    return { valid: [], invalidSlugs: [] };
  }
  const valid: Array<{ merchandiseId: string; quantity: number }> = [];
  const invalidSlugs: string[] = [];

  for (const line of rawLines) {
    const obj = line as { variantId?: unknown; merchandiseId?: unknown; quantity?: unknown; slug?: unknown } | null;
    const rawId =
      typeof obj?.merchandiseId === 'string'
        ? obj.merchandiseId.trim()
        : typeof obj?.variantId === 'string'
          ? obj.variantId.trim()
          : '';
    const qty = typeof obj?.quantity === 'number' ? Math.floor(obj.quantity) : 0;
    const slugLabel = typeof obj?.slug === 'string' && obj.slug.trim() ? obj.slug.trim() : rawId || 'producto';

    if (!isValidShopifyVariantGid(rawId) || !Number.isInteger(qty) || qty < 1 || qty > 50) {
      invalidSlugs.push(slugLabel);
      continue;
    }
    valid.push({ merchandiseId: rawId, quantity: qty });
  }

  return { valid, invalidSlugs };
}

export function sanitizeBuyerIp(raw: string | undefined): string | undefined {
  if (!raw) return undefined;
  let ip = raw.split(',')[0].trim();
  if (ip.startsWith('::ffff:')) {
    ip = ip.slice('::ffff:'.length);
  }
  // Skip loopback / link-local addresses that Shopify rejects in Buyer-IP
  if (!ip || ip === '127.0.0.1' || ip === '::1' || ip.startsWith('10.') || ip.startsWith('192.168.')) {
    return undefined;
  }
  if (/^[0-9a-fA-F.:]+$/.test(ip)) {
    return ip;
  }
  return undefined;
}

export function isValidSafeHttpsUrl(raw: string | undefined): boolean {
  if (!raw) return false;
  try {
    const parsed = new URL(raw.trim());
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function buildStorefrontGraphqlUrl(domain: string, apiVersion: string): string {
  const cleanDomain = normalizeShopifyDomain(domain);
  if (!isValidShopifyDomain(cleanDomain)) {
    throw new Error(`Dominio de Shopify inválido: "${cleanDomain || 'vacío'}"`);
  }
  const cleanVersion = sanitizeEnvValue(apiVersion) || '2025-01';
  const safeVersion = API_VERSION_RE.test(cleanVersion) ? cleanVersion : '2025-01';
  const endpoint = `https://${cleanDomain}/api/${safeVersion}/graphql.json`;
  // Validate with URL parser to prevent malformed fetch URLs
  new URL(endpoint);
  return endpoint;
}

export function getShopifyConfig(env: NodeJS.ProcessEnv = process.env): ShopifyConfig {
  const normalizedDomain = normalizeShopifyDomain(env.SHOPIFY_STORE_DOMAIN);
  const storeDomain = isValidShopifyDomain(normalizedDomain) ? normalizedDomain : '';
  const rawVersion = sanitizeEnvValue(env.SHOPIFY_API_VERSION || '2025-01');
  const apiVersion = API_VERSION_RE.test(rawVersion) ? rawVersion : '2025-01';
  const storefrontPrivateToken = sanitizeEnvValue(env.SHOPIFY_STOREFRONT_PRIVATE_TOKEN);
  const storefrontPublicToken = sanitizeEnvValue(env.SHOPIFY_STOREFRONT_PUBLIC_TOKEN);
  const adminAccessToken = sanitizeEnvValue(env.SHOPIFY_ADMIN_ACCESS_TOKEN);
  const webhookSecret = (env.SHOPIFY_WEBHOOK_SECRET || '').trim();
  const rawAccountUrl = (env.SHOPIFY_ACCOUNT_URL || '').trim();
  const accountUrl = isValidSafeHttpsUrl(rawAccountUrl)
    ? rawAccountUrl
    : storeDomain
      ? `https://${storeDomain}/account`
      : '';

  const storefrontConfigured = Boolean(
    storeDomain && (storefrontPrivateToken || storefrontPublicToken)
  );
  const adminConfigured = Boolean(storeDomain && adminAccessToken);

  return {
    storeDomain,
    apiVersion,
    storefrontPrivateToken,
    storefrontPublicToken,
    adminAccessToken,
    webhookSecret,
    accountUrl,
    storefrontConfigured,
    adminConfigured,
    configured: storefrontConfigured,
  };
}

export interface WelcomeDiscountConfig {
  code: string;
  rate: number;
  percent: number;
}

export function getWelcomeDiscountConfig(env: NodeJS.ProcessEnv = process.env): WelcomeDiscountConfig {
  const rawCode = (env.WELCOME_DISCOUNT_CODE || 'BIENVENIDO20').trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
  const code = rawCode || 'BIENVENIDO20';
  const parsedRate = Number.parseFloat(env.WELCOME_DISCOUNT_RATE || '0.2');
  const rate = Number.isFinite(parsedRate) && parsedRate > 0 && parsedRate <= 1 ? parsedRate : 0.2;
  return {
    code,
    rate,
    percent: Math.round(rate * 100),
  };
}

export function normalizePromoCode(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw.trim().toUpperCase().replace(/\s+/g, '').slice(0, 64);
}

export interface ShopifyCartDiscountAllocation {
  discountedAmount?: { amount: string; currencyCode: string };
}

export interface ShopifyCartDiscountCode {
  code: string;
  applicable: boolean;
}

export interface ShopifyCartSummary {
  id: string;
  checkoutUrl: string;
  totalQuantity: number;
  discountCodes?: ShopifyCartDiscountCode[];
  discountAllocations?: ShopifyCartDiscountAllocation[];
  cost: {
    subtotalAmount: { amount: string; currencyCode: string };
    totalAmount: { amount: string; currencyCode: string };
  };
}

export function extractShopifyCartDiscount(cart: ShopifyCartSummary | null | undefined): {
  discountAmount: number;
  subtotalAmount: number;
  totalAmount: number;
  currencyCode: string;
  applicableCodes: string[];
  rejectedCodes: string[];
} {
  const subtotalAmount = Number.parseFloat(cart?.cost?.subtotalAmount?.amount || '0') || 0;
  const totalAmount = Number.parseFloat(cart?.cost?.totalAmount?.amount || '0') || 0;
  const currencyCode = cart?.cost?.totalAmount?.currencyCode || cart?.cost?.subtotalAmount?.currencyCode || 'EUR';

  const allocated = (cart?.discountAllocations || []).reduce((sum, alloc) => {
    const val = Number.parseFloat(alloc?.discountedAmount?.amount || '0');
    return sum + (Number.isFinite(val) && val > 0 ? val : 0);
  }, 0);
  const diffFallback = subtotalAmount > totalAmount ? subtotalAmount - totalAmount : 0;
  const discountAmount = Number((allocated > 0 ? allocated : diffFallback).toFixed(2));

  const applicableCodes: string[] = [];
  const rejectedCodes: string[] = [];
  for (const dc of cart?.discountCodes || []) {
    if (!dc?.code) continue;
    if (dc.applicable) {
      applicableCodes.push(dc.code.toUpperCase());
    } else {
      rejectedCodes.push(dc.code.toUpperCase());
    }
  }

  return {
    discountAmount,
    subtotalAmount: Number(subtotalAmount.toFixed(2)),
    totalAmount: Number(totalAmount.toFixed(2)),
    currencyCode,
    applicableCodes,
    rejectedCodes,
  };
}

export function getPublicShopifyStatus(config: ShopifyConfig) {
  return {
    configured: config.configured,
    storefrontConfigured: config.storefrontConfigured,
    adminConfigured: config.adminConfigured,
    webhookConfigured: Boolean(config.webhookSecret),
    storeDomain: config.storeDomain || '',
    apiVersion: config.apiVersion,
    accountUrl: config.accountUrl || '',
    promoEnabled: true,
  };
}

export function verifyShopifyWebhookHmac(
  rawBody: Buffer,
  hmacHeader: string | undefined,
  secret: string
): boolean {
  if (!secret || !hmacHeader || !Buffer.isBuffer(rawBody)) {
    return false;
  }
  const digest = crypto
    .createHmac('sha256', secret)
    .update(rawBody)
    .digest('base64');
  const expectedBuf = Buffer.from(digest, 'utf8');
  const receivedBuf = Buffer.from(hmacHeader.trim(), 'utf8');
  if (expectedBuf.length !== receivedBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(expectedBuf, receivedBuf);
}

export function mapShopifyProductNode(node: ShopifyProductNode): MappedShopifyProduct {
  const variantNodes = Array.isArray(node.variants?.nodes) ? node.variants!.nodes! : [];
  const variant =
    variantNodes.find((v) => v.availableForSale && isValidShopifyVariantGid(v.id)) ||
    variantNodes.find((v) => isValidShopifyVariantGid(v.id)) ||
    variantNodes[0];
  const parsedPrice = Number.parseFloat(variant?.price?.amount || '0');
  const price = Number.isFinite(parsedPrice) && parsedPrice >= 0 ? Number(parsedPrice.toFixed(2)) : 0;
  const qty =
    typeof variant?.quantityAvailable === 'number' && Number.isFinite(variant.quantityAvailable)
      ? Math.max(0, Math.floor(variant.quantityAvailable))
      : variant?.availableForSale
        ? 10
        : 0;
  return {
    shopifyProductId: node.id,
    shopifyVariantId: isValidShopifyVariantGid(variant?.id) ? variant.id.trim() : '',
    shopifyHandle: node.handle,
    title: node.title,
    description: node.description || '',
    artistName: node.vendor || '',
    category: node.productType || 'Poster',
    tags: Array.isArray(node.tags) ? node.tags : [],
    price,
    image: node.featuredImage?.url || '',
    stock: qty,
    available: Boolean(node.availableForSale ?? variant?.availableForSale ?? true),
  };
}

function escapeCsvCell(value: unknown): string {
  let str = String(value ?? '');
  // Neutralize CSV formula injection for spreadsheet apps
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildShopifyCsvExport(
  products: SyncProductInput[],
  baseUrl = ''
): string {
  const cleanBase = baseUrl.replace(/\/+$/, '');
  const headers = [
    'Handle',
    'Title',
    'Body (HTML)',
    'Vendor',
    'Product Category',
    'Type',
    'Tags',
    'Published',
    'Option1 Name',
    'Option1 Value',
    'Variant SKU',
    'Variant Inventory Qty',
    'Variant Inventory Policy',
    'Variant Fulfillment Service',
    'Variant Price',
    'Variant Requires Shipping',
    'Variant Taxable',
    'Image Src',
    'Image Alt Text',
    'Status',
  ];

  const rows = products.map((product) => {
    const rawImg = (product.image || '').trim();
    const imageSrc = /^https:\/\//i.test(rawImg)
      ? rawImg
      : cleanBase && rawImg.startsWith('/')
        ? `${cleanBase}${rawImg}`
        : '';
    const tags = [
      ...(Array.isArray(product.tags) ? product.tags : []),
      product.artistName,
      product.creatorHandle || '@javii.designs',
      'poster',
    ]
      .filter(Boolean)
      .join(', ');

    const bodyText = (product.description || `Póster ${product.name} · ${product.size}`)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');

    return [
      product.slug,
      product.name,
      `<p>${bodyText}</p>`,
      product.artistName,
      'Home & Garden > Decor > Artwork > Posters, Prints, & Visual Artwork',
      product.category || 'Poster',
      tags,
      product.available ? 'TRUE' : 'FALSE',
      'Tamaño',
      product.size || '32 × 45 cm',
      `J2-${product.slug.toUpperCase().slice(0, 32)}`,
      Math.max(0, Math.floor(product.stock)),
      'deny',
      'manual',
      Number(product.price || 0).toFixed(2),
      'TRUE',
      'TRUE',
      imageSrc,
      `${product.name} — ${product.artistName}`,
      product.available ? 'active' : 'draft',
    ]
      .map(escapeCsvCell)
      .join(',');
  });

  return [headers.join(','), ...rows].join('\r\n');
}

interface GraphQLResponse<T> {
  data?: T;
  errors?: Array<{ message?: string }>;
}

export async function shopifyStorefrontFetch<T>(
  config: ShopifyConfig,
  query: string,
  variables: Record<string, unknown> = {},
  buyerIp?: string
): Promise<T> {
  if (!config.storefrontConfigured || !isValidShopifyDomain(config.storeDomain)) {
    throw new Error('SHOPIFY_STOREFRONT_NOT_CONFIGURED');
  }
  const url = buildStorefrontGraphqlUrl(config.storeDomain, config.apiVersion);
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'application/json',
  };
  const safeBuyerIp = sanitizeBuyerIp(buyerIp);
  if (config.storefrontPrivateToken) {
    headers['Shopify-Storefront-Private-Token'] = sanitizeEnvValue(config.storefrontPrivateToken);
    if (safeBuyerIp) {
      headers['Shopify-Storefront-Buyer-IP'] = safeBuyerIp;
    }
  } else {
    headers['X-Shopify-Storefront-Access-Token'] = sanitizeEnvValue(config.storefrontPublicToken);
  }

  const response = await fetch(url, {
    method: 'POST',
    headers,
    body: JSON.stringify({ query, variables }),
  });

  const rawText = await response.text();
  let payload: GraphQLResponse<T> | null = null;
  if (rawText) {
    try {
      payload = JSON.parse(rawText) as GraphQLResponse<T>;
    } catch {
      payload = null;
    }
  }

  if (!response.ok) {
    const gqlMsg = payload?.errors?.map((e) => e.message || 'GraphQL error').join('; ');
    throw new Error(
      gqlMsg
        ? `Shopify Storefront API HTTP ${response.status}: ${gqlMsg}`
        : `Shopify Storefront API HTTP ${response.status}`
    );
  }

  if (!payload) {
    throw new Error('Shopify Storefront API devolvió una respuesta no válida (no JSON).');
  }
  if (payload.errors && payload.errors.length > 0) {
    throw new Error(payload.errors.map((e) => e.message || 'GraphQL error').join('; '));
  }
  if (!payload.data) {
    throw new Error('Shopify Storefront API returned empty data');
  }
  return payload.data;
}

export async function shopifyAdminFetch<T>(
  config: ShopifyConfig,
  query: string,
  variables: Record<string, unknown> = {}
): Promise<T> {
  if (!config.adminConfigured || !isValidShopifyDomain(config.storeDomain)) {
    throw new Error('SHOPIFY_ADMIN_NOT_CONFIGURED');
  }
  const cleanDomain = normalizeShopifyDomain(config.storeDomain);
  const url = `https://${cleanDomain}/admin/api/${config.apiVersion}/graphql.json`;
  new URL(url);
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      'X-Shopify-Access-Token': sanitizeEnvValue(config.adminAccessToken),
    },
    body: JSON.stringify({ query, variables }),
  });

  const rawText = await response.text();
  let payload: GraphQLResponse<T> | null = null;
  if (rawText) {
    try {
      payload = JSON.parse(rawText) as GraphQLResponse<T>;
    } catch {
      payload = null;
    }
  }

  if (!response.ok) {
    const gqlMsg = payload?.errors?.map((e) => e.message || 'GraphQL error').join('; ');
    throw new Error(
      gqlMsg
        ? `Shopify Admin API HTTP ${response.status}: ${gqlMsg}`
        : `Shopify Admin API HTTP ${response.status}`
    );
  }

  if (!payload) {
    throw new Error('Shopify Admin API devolvió una respuesta no válida (no JSON).');
  }
  if (payload.errors && payload.errors.length > 0) {
    throw new Error(payload.errors.map((e) => e.message || 'GraphQL error').join('; '));
  }
  if (!payload.data) {
    throw new Error('Shopify Admin API returned empty data');
  }
  return payload.data;
}

export const STOREFRONT_PRODUCTS_QUERY = `#graphql
  query StorefrontProducts($first: Int!) {
    products(first: $first) {
      nodes {
        id
        handle
        title
        description
        vendor
        productType
        tags
        availableForSale
        featuredImage {
          url
          altText
        }
        variants(first: 10) {
          nodes {
            id
            title
            availableForSale
            quantityAvailable
            price {
              amount
              currencyCode
            }
          }
        }
      }
    }
  }
`;

export const STOREFRONT_PRODUCTS_QUERY_NO_INVENTORY = `#graphql
  query StorefrontProductsNoInventory($first: Int!) {
    products(first: $first) {
      nodes {
        id
        handle
        title
        description
        vendor
        productType
        tags
        availableForSale
        featuredImage {
          url
          altText
        }
        variants(first: 10) {
          nodes {
            id
            title
            availableForSale
            price {
              amount
              currencyCode
            }
          }
        }
      }
    }
  }
`;

export const STOREFRONT_CART_CREATE_MUTATION = `#graphql
  mutation CartCreate($input: CartInput!) {
    cartCreate(input: $input) {
      cart {
        id
        checkoutUrl
        totalQuantity
        discountCodes {
          code
          applicable
        }
        discountAllocations {
          discountedAmount {
            amount
            currencyCode
          }
        }
        cost {
          subtotalAmount {
            amount
            currencyCode
          }
          totalAmount {
            amount
            currencyCode
          }
        }
      }
      userErrors {
        code
        field
        message
      }
    }
  }
`;

export const STOREFRONT_CART_LINES_ADD_MUTATION = `#graphql
  mutation CartLinesAdd($cartId: ID!, $lines: [CartLineInput!]!) {
    cartLinesAdd(cartId: $cartId, lines: $lines) {
      cart {
        id
        checkoutUrl
        totalQuantity
        discountCodes {
          code
          applicable
        }
        discountAllocations {
          discountedAmount {
            amount
            currencyCode
          }
        }
        cost {
          subtotalAmount {
            amount
            currencyCode
          }
          totalAmount {
            amount
            currencyCode
          }
        }
      }
      userErrors {
        code
        field
        message
      }
    }
  }
`;

export const STOREFRONT_CART_DISCOUNT_CODES_UPDATE_MUTATION = `#graphql
  mutation CartDiscountCodesUpdate($cartId: ID!, $discountCodes: [String!]!) {
    cartDiscountCodesUpdate(cartId: $cartId, discountCodes: $discountCodes) {
      cart {
        id
        checkoutUrl
        totalQuantity
        discountCodes {
          code
          applicable
        }
        discountAllocations {
          discountedAmount {
            amount
            currencyCode
          }
        }
        cost {
          subtotalAmount {
            amount
            currencyCode
          }
          totalAmount {
            amount
            currencyCode
          }
        }
      }
      userErrors {
        code
        field
        message
      }
    }
  }
`;

export const ADMIN_CUSTOMER_ORDERS_QUERY = `#graphql
  query CustomerByEmail($query: String!) {
    customers(first: 5, query: $query) {
      nodes {
        id
        email
        numberOfOrders
        tags
      }
    }
  }
`;

export const ADMIN_TAGS_ADD_MUTATION = `#graphql
  mutation TagsAdd($id: ID!, $tags: [String!]!) {
    tagsAdd(id: $id, tags: $tags) {
      node {
        id
      }
      userErrors {
        field
        message
      }
    }
  }
`;

export const STOREFRONT_CUSTOMER_LOGIN_MUTATION = `#graphql
  mutation CustomerAccessTokenCreate($input: CustomerAccessTokenCreateInput!) {
    customerAccessTokenCreate(input: $input) {
      customerAccessToken {
        accessToken
        expiresAt
      }
      customerUserErrors {
        code
        field
        message
      }
    }
  }
`;

export const STOREFRONT_CUSTOMER_CREATE_MUTATION = `#graphql
  mutation CustomerCreate($input: CustomerCreateInput!) {
    customerCreate(input: $input) {
      customer {
        id
        email
        firstName
        lastName
      }
      customerUserErrors {
        code
        field
        message
      }
    }
  }
`;

export const STOREFRONT_CUSTOMER_RECOVER_MUTATION = `#graphql
  mutation CustomerRecover($email: String!) {
    customerRecover(email: $email) {
      customerUserErrors {
        code
        field
        message
      }
    }
  }
`;

export const STOREFRONT_CUSTOMER_QUERY = `#graphql
  query CustomerProfile($customerAccessToken: String!) {
    customer(customerAccessToken: $customerAccessToken) {
      id
      email
      firstName
      lastName
      phone
      defaultAddress {
        id
        name
        address1
        city
        zip
        country
        phone
      }
      orders(first: 20, sortKey: PROCESSED_AT, reverse: true) {
        nodes {
          id
          name
          orderNumber
          processedAt
          financialStatus
          fulfillmentStatus
          statusUrl
          totalPrice {
            amount
            currencyCode
          }
          lineItems(first: 20) {
            nodes {
              title
              quantity
              variant {
                image {
                  url
                }
                price {
                  amount
                  currencyCode
                }
              }
            }
          }
        }
      }
    }
  }
`;

export const ADMIN_PRODUCT_SET_MUTATION = `#graphql
  mutation SyncPosterProduct($synchronous: Boolean!, $productSet: ProductSetInput!) {
    productSet(synchronous: $synchronous, input: $productSet) {
      product {
        id
        handle
        title
        variants(first: 1) {
          nodes {
            id
          }
        }
      }
      userErrors {
        code
        field
        message
      }
    }
  }
`;
