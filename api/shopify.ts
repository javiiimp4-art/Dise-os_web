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

export function normalizeShopifyDomain(raw: string | undefined): string {
  if (!raw) return '';
  const trimmed = raw
    .trim()
    .replace(/^https?:\/\//i, '')
    .replace(/\/+$/, '')
    .toLowerCase();
  return trimmed;
}

export function isValidShopifyDomain(raw: string | undefined): boolean {
  const domain = normalizeShopifyDomain(raw);
  return MYSHOPIFY_DOMAIN_RE.test(domain);
}

export function isValidSafeHttpsUrl(raw: string | undefined): boolean {
  if (!raw) return false;
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function getShopifyConfig(env: NodeJS.ProcessEnv = process.env): ShopifyConfig {
  const normalizedDomain = normalizeShopifyDomain(env.SHOPIFY_STORE_DOMAIN);
  const storeDomain = isValidShopifyDomain(normalizedDomain) ? normalizedDomain : '';
  const rawVersion = (env.SHOPIFY_API_VERSION || '2025-01').trim();
  const apiVersion = API_VERSION_RE.test(rawVersion) ? rawVersion : '2025-01';
  const storefrontPrivateToken = (env.SHOPIFY_STOREFRONT_PRIVATE_TOKEN || '').trim();
  const storefrontPublicToken = (env.SHOPIFY_STOREFRONT_PUBLIC_TOKEN || '').trim();
  const adminAccessToken = (env.SHOPIFY_ADMIN_ACCESS_TOKEN || '').trim();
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

export function getPublicShopifyStatus(config: ShopifyConfig) {
  return {
    configured: config.configured,
    storefrontConfigured: config.storefrontConfigured,
    adminConfigured: config.adminConfigured,
    webhookConfigured: Boolean(config.webhookSecret),
    storeDomain: config.storeDomain || '',
    accountUrl: config.accountUrl || '',
    bulkDiscountRate: 0.2,
    bulkDiscountMinQty: 2,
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
  const variant = node.variants?.nodes?.[0];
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
    shopifyVariantId: variant?.id || '',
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
      '20-off-2plus',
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
  const url = `https://${config.storeDomain}/api/${config.apiVersion}/graphql.json`;
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (config.storefrontPrivateToken) {
    headers['Shopify-Storefront-Private-Token'] = config.storefrontPrivateToken;
    if (buyerIp) {
      headers['Shopify-Storefront-Buyer-IP'] = buyerIp;
    }
  } else {
    headers['X-Shopify-Storefront-Access-Token'] = config.storefrontPublicToken;
  }

  const response = await fetch(url, {
    method: 'POST',
    headers,
    body: JSON.stringify({ query, variables }),
  });

  if (!response.ok) {
    throw new Error(`Shopify Storefront API HTTP ${response.status}`);
  }

  const payload = (await response.json()) as GraphQLResponse<T>;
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
  const url = `https://${config.storeDomain}/admin/api/${config.apiVersion}/graphql.json`;
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Shopify-Access-Token': config.adminAccessToken,
    },
    body: JSON.stringify({ query, variables }),
  });

  if (!response.ok) {
    throw new Error(`Shopify Admin API HTTP ${response.status}`);
  }

  const payload = (await response.json()) as GraphQLResponse<T>;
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
        variants(first: 1) {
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

export const STOREFRONT_CART_CREATE_MUTATION = `#graphql
  mutation CartCreate($input: CartInput!) {
    cartCreate(input: $input) {
      cart {
        id
        checkoutUrl
        totalQuantity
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
