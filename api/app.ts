import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express, { type NextFunction, type Request, type Response } from 'express';
import multer from 'multer';
import Stripe from 'stripe';
import { put } from '@vercel/blob';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth, type DecodedIdToken } from 'firebase-admin/auth';
import firebaseConfig from '../firebase-applet-config.json' with { type: 'json' };
import {
  isEmailConfigured,
  sendOrderNotificationEmail,
  type OrderNotificationPayload,
} from './email.js';
import {
  ADMIN_PRODUCT_SET_MUTATION,
  STOREFRONT_CART_CREATE_MUTATION,
  STOREFRONT_CART_LINES_ADD_MUTATION,
  STOREFRONT_CUSTOMER_CREATE_MUTATION,
  STOREFRONT_CUSTOMER_LOGIN_MUTATION,
  STOREFRONT_CUSTOMER_QUERY,
  STOREFRONT_CUSTOMER_RECOVER_MUTATION,
  STOREFRONT_PRODUCTS_QUERY,
  STOREFRONT_PRODUCTS_QUERY_NO_INVENTORY,
  buildShopifyCsvExport,
  getPublicShopifyStatus,
  getShopifyConfig,
  isValidSafeHttpsUrl,
  isValidShopifyCartGid,
  isValidShopifyVariantGid,
  mapShopifyProductNode,
  sanitizeBuyerIdentity,
  sanitizeCartLines,
  shopifyAdminFetch,
  shopifyStorefrontFetch,
  verifyShopifyWebhookHmac,
  type MappedShopifyProduct,
  type ShopifyConfig,
  type ShopifyProductNode,
  type SyncProductInput,
} from './shopify.js';

function normalizeLookupKey(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

async function fetchShopifyCatalogProducts(
  config: ShopifyConfig,
  buyerIp?: string
): Promise<MappedShopifyProduct[]> {
  try {
    const data = await shopifyStorefrontFetch<{
      products: { nodes: ShopifyProductNode[] };
    }>(config, STOREFRONT_PRODUCTS_QUERY, { first: 250 }, buyerIp);
    return (data.products?.nodes || []).map(mapShopifyProductNode);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    // Fallback automatically when token lacks unauthenticated_read_product_inventory scope
    if (/quantityAvailable|Access denied|inventory/i.test(msg)) {
      const data = await shopifyStorefrontFetch<{
        products: { nodes: ShopifyProductNode[] };
      }>(config, STOREFRONT_PRODUCTS_QUERY_NO_INVENTORY, { first: 250 }, buyerIp);
      return (data.products?.nodes || []).map(mapShopifyProductNode);
    }
    throw err;
  }
}

function resolveVariantIdFromCatalog(
  catalog: MappedShopifyProduct[],
  slug?: string,
  title?: string
): string {
  if (slug) {
    const exactHandle = catalog.find(
      (p) =>
        p.shopifyHandle.toLowerCase() === slug.toLowerCase() &&
        isValidShopifyVariantGid(p.shopifyVariantId)
    );
    if (exactHandle) return exactHandle.shopifyVariantId;

    const slugKey = normalizeLookupKey(slug);
    const fuzzyHandle = catalog.find(
      (p) =>
        normalizeLookupKey(p.shopifyHandle) === slugKey &&
        isValidShopifyVariantGid(p.shopifyVariantId)
    );
    if (fuzzyHandle) return fuzzyHandle.shopifyVariantId;
  }

  if (title) {
    const titleKey = normalizeLookupKey(title);
    const byTitle = catalog.find(
      (p) =>
        normalizeLookupKey(p.title) === titleKey &&
        isValidShopifyVariantGid(p.shopifyVariantId)
    );
    if (byTitle) return byTitle.shopifyVariantId;
  }

  return '';
}

function extractRequestBuyerIp(req: Request): string | undefined {
  return typeof req.headers['x-forwarded-for'] === 'string'
    ? req.headers['x-forwarded-for'].split(',')[0].trim()
    : req.socket.remoteAddress || undefined;
}

function formatShopifyUserErrors(
  userErrors: Array<{ code?: string; field?: string[]; message: string }>
): string {
  return userErrors
    .map((e) => {
      const fieldStr = Array.isArray(e.field) && e.field.length > 0 ? `${e.field.join('.')}: ` : '';
      return `${fieldStr}${e.message}`;
    })
    .join(' · ');
}

const adminApp = getApps().length
  ? getApp()
  : initializeApp({ projectId: firebaseConfig.projectId });
const adminAuth = getAuth(adminApp);

const ADMIN_EMAIL = (process.env.ADMIN_EMAIL || 'javiii.mp4@gmail.com').toLowerCase();
const UPLOADS_DIR = path.resolve(process.cwd(), 'uploads');

const ALLOWED_IMAGE_MIMES: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/avif': '.avif',
};

function hasValidImageMagicBytes(buffer: Buffer, mimeType: string): boolean {
  if (buffer.length < 12) return false;
  if (mimeType === 'image/jpeg') {
    return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }
  if (mimeType === 'image/png') {
    return (
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47
    );
  }
  if (mimeType === 'image/webp') {
    return (
      buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buffer.subarray(8, 12).toString('ascii') === 'WEBP'
    );
  }
  if (mimeType === 'image/avif') {
    return buffer.subarray(4, 8).toString('ascii') === 'ftyp';
  }
  return false;
}

function getStripeClient(): Stripe | null {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key || key.trim() === '') return null;
  return new Stripe(key);
}

function resolveBaseUrl(req: Request): string {
  const envUrl = process.env.APP_URL;
  if (envUrl && /^https?:\/\//i.test(envUrl)) {
    return envUrl.replace(/\/+$/, '');
  }
  const protoHeader = req.headers['x-forwarded-proto'];
  const proto = typeof protoHeader === 'string' ? protoHeader.split(',')[0].trim() : 'http';
  const hostHeader = req.headers['x-forwarded-host'] || req.headers.host || 'localhost:3000';
  const host = typeof hostHeader === 'string' ? hostHeader.split(',')[0].trim() : 'localhost:3000';
  return `${proto}://${host}`;
}

interface AuthenticatedRequest extends Request {
  authUser?: DecodedIdToken;
}

async function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    res.status(401).json({ error: 'UNAUTHORIZED', message: 'Sesión requerida.' });
    return;
  }
  const token = header.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: 'UNAUTHORIZED', message: 'Token inválido.' });
    return;
  }
  try {
    const decoded = await adminAuth.verifyIdToken(token);
    req.authUser = decoded;
    next();
  } catch {
    res.status(401).json({ error: 'INVALID_TOKEN', message: 'No se pudo verificar la sesión.' });
  }
}

async function requireAdmin(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  await requireAuth(req, res, () => {
    const user = req.authUser;
    if (
      !user ||
      !user.email_verified ||
      (user.email || '').toLowerCase() !== ADMIN_EMAIL
    ) {
      res.status(403).json({ error: 'FORBIDDEN', message: 'Acceso exclusivo para administración.' });
      return;
    }
    next();
  });
}

// Verified webhook event cache (for instant status lookups in preview/single-instance)
const verifiedSessions = new Map<
  string,
  { paymentStatus: string; orderId: string; amountTotal: number; verifiedAt: string }
>();
const orderPayloadCache = new Map<string, OrderNotificationPayload>();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
});

export function createApp() {
  const app = express();
  app.set('trust proxy', 1);

  // Security headers
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  // Stripe Webhook MUST receive raw Buffer body before express.json()
  app.post(
    '/api/webhooks/stripe',
    express.raw({ type: 'application/json' }),
    (req: Request, res: Response) => {
      const stripe = getStripeClient();
      const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
      if (!stripe || !webhookSecret) {
        res.status(503).json({ error: 'STRIPE_WEBHOOK_NOT_CONFIGURED' });
        return;
      }

      const signature = req.headers['stripe-signature'];
      if (typeof signature !== 'string') {
        res.status(400).json({ error: 'MISSING_SIGNATURE' });
        return;
      }

      try {
        const event = stripe.webhooks.constructEvent(req.body, signature, webhookSecret);
        if (event.type === 'checkout.session.completed') {
          const session = event.data.object as Stripe.Checkout.Session;
          const orderId = session.metadata?.orderId || '';
          verifiedSessions.set(session.id, {
            paymentStatus: session.payment_status || 'paid',
            orderId,
            amountTotal: session.amount_total ?? 0,
            verifiedAt: new Date().toISOString(),
          });
          const cachedOrder = orderPayloadCache.get(orderId);
          if (cachedOrder) {
            void sendOrderNotificationEmail({
              ...cachedOrder,
              paymentStatus: 'Pagado',
            }).catch((err) => console.error('Order confirmation email failed:', err));
          }
        }
        res.json({ received: true });
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Webhook signature invalid';
        res.status(400).json({ error: 'WEBHOOK_ERROR', message: msg });
      }
    }
  );

  // Shopify Webhook MUST receive raw Buffer body before express.json()
  app.post(
    '/api/webhooks/shopify',
    express.raw({ type: 'application/json' }),
    (req: Request, res: Response) => {
      const config = getShopifyConfig();
      if (!config.webhookSecret) {
        res.status(503).json({ error: 'SHOPIFY_WEBHOOK_NOT_CONFIGURED' });
        return;
      }
      const hmacHeader = req.headers['x-shopify-hmac-sha256'];
      const topicHeader = req.headers['x-shopify-topic'];
      if (
        typeof hmacHeader !== 'string' ||
        !Buffer.isBuffer(req.body) ||
        !verifyShopifyWebhookHmac(req.body, hmacHeader, config.webhookSecret)
      ) {
        res.status(401).json({ error: 'INVALID_SHOPIFY_SIGNATURE' });
        return;
      }

      try {
        const payload = JSON.parse(req.body.toString('utf8')) as {
          id?: number | string;
          name?: string;
          email?: string;
          total_price?: string;
          financial_status?: string;
          shipping_address?: {
            name?: string;
            address1?: string;
            city?: string;
            zip?: string;
            country?: string;
            phone?: string;
          };
          line_items?: Array<{
            product_id?: number | string;
            title?: string;
            vendor?: string;
            variant_title?: string;
            price?: string;
            quantity?: number;
          }>;
        };

        if (topicHeader === 'orders/paid' || topicHeader === 'orders/create') {
          const lineItems = Array.isArray(payload.line_items) ? payload.line_items : [];
          const totalNum = Number.parseFloat(payload.total_price || '0') || 0;
          void sendOrderNotificationEmail({
            orderId: String(payload.id || 'shopify'),
            orderNumber: String(payload.name || payload.id || 'SHOPIFY'),
            customerName: payload.shipping_address?.name || 'Cliente Shopify',
            customerEmail: payload.email || '',
            shippingAddress: {
              fullName: payload.shipping_address?.name || '',
              line1: payload.shipping_address?.address1 || '',
              city: payload.shipping_address?.city || '',
              postalCode: payload.shipping_address?.zip || '',
              country: payload.shipping_address?.country || '',
              phone: payload.shipping_address?.phone || '',
            },
            items: lineItems.slice(0, 50).map((li) => ({
              productId: String(li.product_id || ''),
              name: String(li.title || 'Póster').slice(0, 160),
              artistName: String(li.vendor || '').slice(0, 100),
              size: String(li.variant_title || '32 × 45 cm').slice(0, 40),
              price: Number.parseFloat(li.price || '0') || 0,
              quantity: Math.max(1, Math.floor(Number(li.quantity || 1))),
            })),
            subtotal: totalNum,
            shippingCost: 0,
            total: totalNum,
            paymentStatus: payload.financial_status === 'paid' ? 'Pagado' : 'Pendiente',
          }).catch((err) => console.error('Shopify order email failed:', err));
        }

        res.json({ received: true });
      } catch {
        res.status(400).json({ error: 'INVALID_SHOPIFY_PAYLOAD' });
      }
    }
  );

  app.use(express.json({ limit: '1mb' }));

  // Serve local uploads safely when BLOB_READ_WRITE_TOKEN is not configured
  if (fs.existsSync(UPLOADS_DIR)) {
    app.use('/uploads', express.static(UPLOADS_DIR, { maxAge: '7d' }));
  } else {
    app.use('/uploads', (_req, res, next) => {
      if (fs.existsSync(UPLOADS_DIR)) {
        express.static(UPLOADS_DIR, { maxAge: '7d' })(_req, res, next);
      } else {
        res.status(404).end();
      }
    });
  }

  // Public environment capability check (booleans only, never secrets)
  app.get('/api/health-config', (_req: Request, res: Response) => {
    const shopify = getPublicShopifyStatus(getShopifyConfig());
    res.json({
      stripeConfigured: Boolean(process.env.STRIPE_SECRET_KEY),
      webhookConfigured: Boolean(process.env.STRIPE_WEBHOOK_SECRET),
      blobConfigured: Boolean(process.env.BLOB_READ_WRITE_TOKEN),
      emailConfigured: isEmailConfigured(),
      shopifyConfigured: shopify.configured,
      shopifyAdminConfigured: shopify.adminConfigured,
      shopifyWebhookConfigured: shopify.webhookConfigured,
      shopifyStoreDomain: shopify.storeDomain,
      shopifyAccountUrl: shopify.accountUrl,
    });
  });

  // --- Shopify Headless / Storefront API ---
  app.get('/api/shopify/status', (_req: Request, res: Response) => {
    res.json(getPublicShopifyStatus(getShopifyConfig()));
  });

  app.get('/api/shopify/products', async (req: Request, res: Response) => {
    const config = getShopifyConfig();
    if (!config.storefrontConfigured) {
      res.json({
        configured: false,
        storeDomain: '',
        products: [],
      });
      return;
    }

    try {
      const buyerIp = extractRequestBuyerIp(req);
      const products = await fetchShopifyCatalogProducts(config, buyerIp);
      res.json({
        configured: true,
        storeDomain: config.storeDomain,
        apiVersion: config.apiVersion,
        products,
      });
    } catch (err) {
      const detail = err instanceof Error ? err.message : 'Error desconocido de Shopify.';
      console.error('Shopify products fetch failed:', detail);
      res.status(502).json({
        error: 'SHOPIFY_PRODUCTS_FAILED',
        message: detail,
      });
    }
  });

  app.post('/api/shopify/cart/create', async (req: Request, res: Response) => {
    const config = getShopifyConfig();
    if (!config.storefrontConfigured) {
      res.status(503).json({
        error: 'SHOPIFY_NOT_CONFIGURED',
        message:
          'Conecta las variables SHOPIFY_STORE_DOMAIN y SHOPIFY_STOREFRONT_PRIVATE_TOKEN (o PUBLIC_TOKEN) para abrir el pago y envío en Shopify.',
      });
      return;
    }

    const body = req.body as {
      lines?: Array<{
        variantId?: string;
        merchandiseId?: string;
        quantity?: number;
        slug?: string;
        title?: string;
      }>;
      email?: string;
      customerAccessToken?: string;
      note?: string;
    };

    const rawLines = Array.isArray(body?.lines) ? body.lines : [];
    if (rawLines.length === 0 || rawLines.length > 50) {
      res.status(400).json({ error: 'INVALID_CART_LINES', message: 'Tu cesta está vacía.' });
      return;
    }

    const buyerIp = extractRequestBuyerIp(req);
    const lines: Array<{ merchandiseId: string; quantity: number }> = [];
    const unresolvedItems: Array<{ index: number; slug: string; title: string; quantity: number }> = [];

    for (let i = 0; i < rawLines.length; i++) {
      const line = rawLines[i];
      const rawId =
        typeof line?.merchandiseId === 'string'
          ? line.merchandiseId.trim()
          : typeof line?.variantId === 'string'
            ? line.variantId.trim()
            : '';
      const qty = typeof line?.quantity === 'number' ? Math.floor(line.quantity) : 0;
      const slug = typeof line?.slug === 'string' ? line.slug.trim() : '';
      const title = typeof line?.title === 'string' ? line.title.trim() : '';

      if (!Number.isInteger(qty) || qty < 1 || qty > 50) {
        res.status(400).json({
          error: 'INVALID_LINE_QUANTITY',
          message: `Cantidad inválida para "${title || slug || 'producto'}".`,
        });
        return;
      }

      if (isValidShopifyVariantGid(rawId)) {
        lines.push({ merchandiseId: rawId, quantity: qty });
      } else {
        unresolvedItems.push({ index: i, slug, title, quantity: qty });
      }
    }

    // Attempt server-side lookup from live Shopify Storefront API for any missing/legacy variant IDs
    if (unresolvedItems.length > 0) {
      let liveCatalog: MappedShopifyProduct[] = [];
      try {
        liveCatalog = await fetchShopifyCatalogProducts(config, buyerIp);
      } catch (err) {
        const detail = err instanceof Error ? err.message : 'Error al consultar Shopify.';
        console.error('Shopify variant resolution failed:', detail);
        res.status(502).json({
          error: 'SHOPIFY_PRODUCTS_FAILED',
          message: detail,
        });
        return;
      }

      const stillMissing: string[] = [];
      for (const item of unresolvedItems) {
        const resolvedId = resolveVariantIdFromCatalog(liveCatalog, item.slug, item.title);
        if (isValidShopifyVariantGid(resolvedId)) {
          lines.push({ merchandiseId: resolvedId, quantity: item.quantity });
        } else {
          stillMissing.push(item.title || item.slug || 'producto');
        }
      }

      if (stillMissing.length > 0) {
        res.status(422).json({
          error: 'MISSING_SHOPIFY_VARIANT',
          missingProducts: stillMissing,
          message: `Estos pósters no se encontraron en Shopify o no tienen variante publicada (gid://shopify/ProductVariant/...): ${stillMissing.join(', ')}.`,
        });
        return;
      }
    }

    const totalQty = lines.reduce((sum, l) => sum + l.quantity, 0);
    const hasBulkDiscount = totalQty >= 2;
    const attributes = [
      { key: 'source', value: 'j2-headless-storefront' },
      { key: 'bulk_discount_eligible', value: hasBulkDiscount ? 'yes-20-percent' : 'no' },
      { key: 'poster_quantity', value: String(totalQty) },
    ];

    const buyerIdentity = sanitizeBuyerIdentity({
      email: body?.email,
      customerAccessToken: body?.customerAccessToken,
    });

    try {
      const cartInput: Record<string, unknown> = {
        lines,
        attributes,
        note: hasBulkDiscount
          ? 'Pedido 2+ pósters: aplica descuento automático del 20%.'
          : typeof body?.note === 'string'
            ? body.note.slice(0, 280)
            : '',
      };
      if (Object.keys(buyerIdentity).length > 0) {
        cartInput.buyerIdentity = buyerIdentity;
      }

      const data = await shopifyStorefrontFetch<{
        cartCreate: {
          cart: {
            id: string;
            checkoutUrl: string;
            totalQuantity: number;
            cost: {
              subtotalAmount: { amount: string; currencyCode: string };
              totalAmount: { amount: string; currencyCode: string };
            };
          } | null;
          userErrors: Array<{ code?: string; field?: string[]; message: string }>;
        };
      }>(config, STOREFRONT_CART_CREATE_MUTATION, { input: cartInput }, buyerIp);

      const userErrors = data.cartCreate?.userErrors || [];
      const cart = data.cartCreate?.cart;
      if (userErrors.length > 0) {
        res.status(400).json({
          error: 'SHOPIFY_CART_ERROR',
          userErrors,
          message: formatShopifyUserErrors(userErrors),
        });
        return;
      }
      if (!cart || !isValidSafeHttpsUrl(cart.checkoutUrl)) {
        res.status(400).json({
          error: 'SHOPIFY_CART_ERROR',
          message: `No se pudo crear el checkout en Shopify (checkoutUrl inválida: "${cart?.checkoutUrl || 'vacía'}").`,
        });
        return;
      }

      res.json({
        cartId: cart.id,
        checkoutUrl: cart.checkoutUrl,
        totalQuantity: cart.totalQuantity,
        cost: cart.cost,
      });
    } catch (err) {
      const detail = err instanceof Error ? err.message : 'Error al conectar con el checkout de Shopify.';
      console.error('Shopify cartCreate error:', detail);
      res.status(502).json({
        error: 'SHOPIFY_CART_FAILED',
        message: detail,
      });
    }
  });

  app.post('/api/shopify/cart/add-lines', async (req: Request, res: Response) => {
    const config = getShopifyConfig();
    if (!config.storefrontConfigured) {
      res.status(503).json({
        error: 'SHOPIFY_NOT_CONFIGURED',
        message:
          'Conecta las variables SHOPIFY_STORE_DOMAIN y SHOPIFY_STOREFRONT_PRIVATE_TOKEN (o PUBLIC_TOKEN) para añadir líneas al carrito de Shopify.',
      });
      return;
    }

    const body = req.body as {
      cartId?: string;
      lines?: Array<{ variantId?: string; merchandiseId?: string; quantity?: number; slug?: string }>;
    };

    const cartId = typeof body?.cartId === 'string' ? body.cartId.trim() : '';
    if (!isValidShopifyCartGid(cartId)) {
      res.status(400).json({
        error: 'SHOPIFY_CART_INVALID',
        message: 'El cartId guardado no tiene formato válido gid://shopify/Cart/...',
      });
      return;
    }

    const { valid, invalidSlugs } = sanitizeCartLines(body?.lines);
    if (invalidSlugs.length > 0 || valid.length === 0) {
      res.status(422).json({
        error: 'MISSING_SHOPIFY_VARIANT',
        message:
          invalidSlugs.length > 0
            ? `IDs de variante inválidos (se requiere gid://shopify/ProductVariant/...): ${invalidSlugs.join(', ')}.`
            : 'No se enviaron líneas válidas para añadir al carrito.',
      });
      return;
    }

    try {
      const buyerIp = extractRequestBuyerIp(req);
      const data = await shopifyStorefrontFetch<{
        cartLinesAdd: {
          cart: {
            id: string;
            checkoutUrl: string;
            totalQuantity: number;
            cost: {
              subtotalAmount: { amount: string; currencyCode: string };
              totalAmount: { amount: string; currencyCode: string };
            };
          } | null;
          userErrors: Array<{ code?: string; field?: string[]; message: string }>;
        };
      }>(config, STOREFRONT_CART_LINES_ADD_MUTATION, { cartId, lines: valid }, buyerIp);

      const userErrors = data.cartLinesAdd?.userErrors || [];
      const cart = data.cartLinesAdd?.cart;
      if (userErrors.length > 0) {
        const msg = formatShopifyUserErrors(userErrors);
        const isMissingCart = userErrors.some(
          (e) => e.code === 'CART_DOES_NOT_EXIST' || /cart.*not exist|invalid id/i.test(e.message)
        );
        res.status(400).json({
          error: isMissingCart ? 'SHOPIFY_CART_INVALID' : 'SHOPIFY_CART_ERROR',
          userErrors,
          message: msg,
        });
        return;
      }
      if (!cart || !isValidSafeHttpsUrl(cart.checkoutUrl)) {
        res.status(400).json({
          error: 'SHOPIFY_CART_INVALID',
          message: 'El carrito de Shopify ha caducado o no devolvió una checkoutUrl válida.',
        });
        return;
      }

      res.json({
        cartId: cart.id,
        checkoutUrl: cart.checkoutUrl,
        totalQuantity: cart.totalQuantity,
        cost: cart.cost,
      });
    } catch (err) {
      const detail = err instanceof Error ? err.message : 'Error al actualizar el carrito en Shopify.';
      console.error('Shopify cartLinesAdd error:', detail);
      res.status(502).json({
        error: 'SHOPIFY_CART_FAILED',
        message: detail,
      });
    }
  });

  // Shopify Customer Account API proxy (Storefront API)
  app.post('/api/shopify/customer/login', async (req: Request, res: Response) => {
    const config = getShopifyConfig();
    if (!config.storefrontConfigured) {
      res.status(503).json({
        error: 'SHOPIFY_NOT_CONFIGURED',
        message: 'Las cuentas de Shopify todavía no están configuradas.',
      });
      return;
    }

    const email = typeof req.body?.email === 'string' ? req.body.email.trim() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || password.length < 4 || password.length > 200) {
      res.status(400).json({ error: 'INVALID_CREDENTIALS', message: 'Introduce email y contraseña válidos.' });
      return;
    }

    try {
      const data = await shopifyStorefrontFetch<{
        customerAccessTokenCreate: {
          customerAccessToken: { accessToken: string; expiresAt: string } | null;
          customerUserErrors: Array<{ code?: string; message: string }>;
        };
      }>(config, STOREFRONT_CUSTOMER_LOGIN_MUTATION, { input: { email, password } });

      const errors = data.customerAccessTokenCreate?.customerUserErrors || [];
      const token = data.customerAccessTokenCreate?.customerAccessToken;
      if (errors.length > 0 || !token?.accessToken) {
        res.status(401).json({
          error: 'LOGIN_FAILED',
          message: errors.map((e) => e.message).join(' · ') || 'Credenciales incorrectas en Shopify.',
        });
        return;
      }
      res.json({ accessToken: token.accessToken, expiresAt: token.expiresAt });
    } catch (err) {
      console.error('Shopify customer login failed:', err);
      res.status(502).json({ error: 'SHOPIFY_AUTH_FAILED', message: 'No se pudo iniciar sesión en Shopify.' });
    }
  });

  app.post('/api/shopify/customer/register', async (req: Request, res: Response) => {
    const config = getShopifyConfig();
    if (!config.storefrontConfigured) {
      res.status(503).json({
        error: 'SHOPIFY_NOT_CONFIGURED',
        message: 'Las cuentas de Shopify todavía no están configuradas.',
      });
      return;
    }

    const email = typeof req.body?.email === 'string' ? req.body.email.trim() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const firstName = typeof req.body?.firstName === 'string' ? req.body.firstName.trim().slice(0, 80) : '';
    const lastName = typeof req.body?.lastName === 'string' ? req.body.lastName.trim().slice(0, 80) : '';

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || password.length < 5 || password.length > 200) {
      res.status(400).json({
        error: 'INVALID_REGISTRATION',
        message: 'Usa un email válido y una contraseña de al menos 5 caracteres.',
      });
      return;
    }

    try {
      const data = await shopifyStorefrontFetch<{
        customerCreate: {
          customer: { id: string; email: string; firstName?: string; lastName?: string } | null;
          customerUserErrors: Array<{ code?: string; message: string }>;
        };
      }>(config, STOREFRONT_CUSTOMER_CREATE_MUTATION, {
        input: { email, password, firstName, lastName, acceptsMarketing: false },
      });

      const errors = data.customerCreate?.customerUserErrors || [];
      if (errors.length > 0 || !data.customerCreate?.customer) {
        res.status(400).json({
          error: 'REGISTER_FAILED',
          message: errors.map((e) => e.message).join(' · ') || 'No se pudo crear la cuenta en Shopify.',
        });
        return;
      }

      // Immediately issue customer access token for seamless sign-in
      const loginData = await shopifyStorefrontFetch<{
        customerAccessTokenCreate: {
          customerAccessToken: { accessToken: string; expiresAt: string } | null;
        };
      }>(config, STOREFRONT_CUSTOMER_LOGIN_MUTATION, { input: { email, password } });

      res.json({
        customer: data.customerCreate.customer,
        accessToken: loginData.customerAccessTokenCreate?.customerAccessToken?.accessToken || '',
        expiresAt: loginData.customerAccessTokenCreate?.customerAccessToken?.expiresAt || '',
      });
    } catch (err) {
      console.error('Shopify customer register failed:', err);
      res.status(502).json({ error: 'SHOPIFY_REGISTER_FAILED', message: 'No se pudo crear la cuenta en Shopify.' });
    }
  });

  app.post('/api/shopify/customer/recover', async (req: Request, res: Response) => {
    const config = getShopifyConfig();
    if (!config.storefrontConfigured) {
      res.status(503).json({
        error: 'SHOPIFY_NOT_CONFIGURED',
        message: 'Las cuentas de Shopify todavía no están configuradas.',
      });
      return;
    }

    const email = typeof req.body?.email === 'string' ? req.body.email.trim() : '';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      res.status(400).json({ error: 'INVALID_EMAIL', message: 'Introduce un email válido.' });
      return;
    }

    try {
      await shopifyStorefrontFetch(config, STOREFRONT_CUSTOMER_RECOVER_MUTATION, { email });
      res.json({ sent: true });
    } catch (err) {
      console.error('Shopify customer recover failed:', err);
      res.status(502).json({ error: 'SHOPIFY_RECOVER_FAILED', message: 'No se pudo enviar el correo de recuperación.' });
    }
  });

  app.get('/api/shopify/customer/me', async (req: Request, res: Response) => {
    const config = getShopifyConfig();
    if (!config.storefrontConfigured) {
      res.status(503).json({ error: 'SHOPIFY_NOT_CONFIGURED' });
      return;
    }
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice('Bearer '.length).trim() : '';
    if (!token || token.length < 8 || token.length > 512) {
      res.status(401).json({ error: 'UNAUTHORIZED', message: 'Sesión de Shopify requerida.' });
      return;
    }

    try {
      const data = await shopifyStorefrontFetch<{
        customer: Record<string, unknown> | null;
      }>(config, STOREFRONT_CUSTOMER_QUERY, { customerAccessToken: token });

      if (!data.customer) {
        res.status(401).json({ error: 'INVALID_CUSTOMER_TOKEN', message: 'La sesión ha caducado.' });
        return;
      }
      res.json({ customer: data.customer });
    } catch (err) {
      console.error('Shopify customer profile failed:', err);
      res.status(502).json({ error: 'SHOPIFY_PROFILE_FAILED', message: 'No se pudo cargar tu cuenta de Shopify.' });
    }
  });

  // Admin-gated: sync currently published catalog into Shopify via Admin GraphQL API
  app.post('/api/shopify/sync-products', requireAdmin, async (req: AuthenticatedRequest, res: Response) => {
    const config = getShopifyConfig();
    if (!config.adminConfigured) {
      res.status(503).json({
        error: 'SHOPIFY_ADMIN_NOT_CONFIGURED',
        message:
          'Configura SHOPIFY_STORE_DOMAIN y SHOPIFY_ADMIN_ACCESS_TOKEN para sincronizar automáticamente los pósters con Shopify.',
      });
      return;
    }

    const rawProducts = Array.isArray(req.body?.products) ? (req.body.products as SyncProductInput[]) : [];
    if (rawProducts.length === 0 || rawProducts.length > 150) {
      res.status(400).json({ error: 'INVALID_PRODUCTS_PAYLOAD', message: 'Envía entre 1 y 150 productos.' });
      return;
    }

    const baseUrl = resolveBaseUrl(req);
    const results: Array<{
      slug: string;
      status: 'synced' | 'error';
      shopifyProductId?: string;
      shopifyVariantId?: string;
      error?: string;
    }> = [];

    for (const p of rawProducts) {
      if (!p || typeof p.slug !== 'string' || typeof p.name !== 'string' || !/^[a-z0-9-]+$/.test(p.slug)) {
        continue;
      }
      const rawImg = typeof p.image === 'string' ? p.image.trim() : '';
      const imageUrl = /^https:\/\//i.test(rawImg)
        ? rawImg
        : rawImg.startsWith('/')
          ? `${baseUrl}${rawImg}`
          : '';
      const priceStr = Math.max(0, Number(p.price) || 0).toFixed(2);
      const stockNum = Math.max(0, Math.floor(Number(p.stock) || 0));

      const productSet: Record<string, unknown> = {
        handle: p.slug,
        title: p.name.slice(0, 160),
        descriptionHtml: `<p>${String(p.description || `Póster ${p.name} · ${p.size || '32 × 45 cm'}`)
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;')}</p>`,
        vendor: String(p.artistName || 'J2 Posters').slice(0, 120),
        productType: String(p.category || 'Poster').slice(0, 80),
        status: p.available ? 'ACTIVE' : 'DRAFT',
        tags: [
          ...(Array.isArray(p.tags) ? p.tags.slice(0, 8).map((t) => String(t).slice(0, 40)) : []),
          String(p.artistName || '').slice(0, 40),
          '20-off-2plus',
        ].filter(Boolean),
        productOptions: [
          {
            name: 'Tamaño',
            values: [{ name: String(p.size || '32 × 45 cm').slice(0, 60) }],
          },
        ],
        variants: [
          {
            optionValues: [
              {
                optionName: 'Tamaño',
                name: String(p.size || '32 × 45 cm').slice(0, 60),
              },
            ],
            price: priceStr,
            sku: `J2-${p.slug.toUpperCase().slice(0, 32)}`,
            inventoryPolicy: 'DENY',
            inventoryQuantities: [],
          },
        ],
      };

      if (imageUrl && isValidSafeHttpsUrl(imageUrl)) {
        productSet.files = [
          {
            originalSource: imageUrl,
            contentType: 'IMAGE',
            alt: `${p.name} — ${p.artistName || 'J2 Posters'}`.slice(0, 160),
          },
        ];
      }

      // Avoid empty inventoryQuantities error on stores without locationId
      const variantRef = (productSet.variants as Array<Record<string, unknown>>)[0];
      delete variantRef.inventoryQuantities;
      variantRef.inventoryItem = { tracked: false };
      if (stockNum >= 0) {
        variantRef.sku = `J2-${p.slug.toUpperCase().slice(0, 32)}`;
      }

      try {
        const data = await shopifyAdminFetch<{
          productSet: {
            product: {
              id: string;
              handle: string;
              variants?: { nodes?: Array<{ id: string }> };
            } | null;
            userErrors: Array<{ message: string }>;
          };
        }>(config, ADMIN_PRODUCT_SET_MUTATION, {
          synchronous: true,
          productSet,
        });

        const errors = data.productSet?.userErrors || [];
        if (errors.length > 0 || !data.productSet?.product) {
          results.push({
            slug: p.slug,
            status: 'error',
            error: errors.map((e) => e.message).join(' · ') || 'Error al sincronizar.',
          });
        } else {
          results.push({
            slug: p.slug,
            status: 'synced',
            shopifyProductId: data.productSet.product.id,
            shopifyVariantId: data.productSet.product.variants?.nodes?.[0]?.id || '',
          });
        }
      } catch (err) {
        results.push({
          slug: p.slug,
          status: 'error',
          error: err instanceof Error ? err.message : 'Error de red con Shopify.',
        });
      }
    }

    const syncedCount = results.filter((r) => r.status === 'synced').length;
    const errorCount = results.filter((r) => r.status === 'error').length;
    res.json({ syncedCount, errorCount, results });
  });

  // Admin-gated: export Shopify-ready CSV for instant manual import
  app.post('/api/shopify/export-csv', requireAdmin, (req: AuthenticatedRequest, res: Response) => {
    const rawProducts = Array.isArray(req.body?.products) ? (req.body.products as SyncProductInput[]) : [];
    if (rawProducts.length === 0 || rawProducts.length > 250) {
      res.status(400).json({ error: 'INVALID_PRODUCTS_PAYLOAD', message: 'No hay productos para exportar.' });
      return;
    }
    const baseUrl = resolveBaseUrl(req);
    const csv = buildShopifyCsvExport(rawProducts, baseUrl);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="shopify-posters.csv"');
    res.send(csv);
  });

  // Notify merchant email on new order placement
  app.post('/api/orders/notify', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const body = req.body as Partial<OrderNotificationPayload> | undefined;
    const orderId = typeof body?.orderId === 'string' ? body.orderId.trim() : '';
    const orderNumber = typeof body?.orderNumber === 'string' ? body.orderNumber.trim() : '';
    const itemsRaw = Array.isArray(body?.items) ? body.items : [];
    const addr = body?.shippingAddress;

    if (
      !orderId ||
      !/^[a-zA-Z0-9_-]{1,128}$/.test(orderId) ||
      !orderNumber ||
      orderNumber.length > 64 ||
      !addr ||
      typeof addr.fullName !== 'string' ||
      typeof addr.line1 !== 'string' ||
      typeof addr.city !== 'string' ||
      typeof addr.postalCode !== 'string' ||
      typeof addr.country !== 'string' ||
      itemsRaw.length === 0 ||
      itemsRaw.length > 50
    ) {
      res.status(400).json({ error: 'INVALID_ORDER_PAYLOAD', message: 'Datos de pedido inválidos.' });
      return;
    }

    const items = [];
    for (const item of itemsRaw) {
      if (
        !item ||
        typeof item.productId !== 'string' ||
        typeof item.name !== 'string' ||
        typeof item.price !== 'number' ||
        !Number.isFinite(item.price) ||
        item.price < 0 ||
        typeof item.quantity !== 'number' ||
        !Number.isInteger(item.quantity) ||
        item.quantity < 1 ||
        item.quantity > 50
      ) {
        res.status(400).json({ error: 'INVALID_ORDER_ITEM', message: 'Artículo inválido.' });
        return;
      }
      items.push({
        productId: item.productId.slice(0, 128),
        name: item.name.slice(0, 160),
        artistName: typeof item.artistName === 'string' ? item.artistName.slice(0, 100) : '',
        size: typeof item.size === 'string' && item.size.trim() ? item.size.trim().slice(0, 40) : '32 × 45 cm',
        price: item.price,
        quantity: item.quantity,
      });
    }

    const subtotal =
      typeof body?.subtotal === 'number' && Number.isFinite(body.subtotal) && body.subtotal >= 0
        ? body.subtotal
        : items.reduce((sum, i) => sum + i.price * i.quantity, 0);
    const shippingCost =
      typeof body?.shippingCost === 'number' && Number.isFinite(body.shippingCost) && body.shippingCost >= 0
        ? Math.min(body.shippingCost, 500)
        : 0;
    const total =
      typeof body?.total === 'number' && Number.isFinite(body.total) && body.total >= 0
        ? body.total
        : subtotal + shippingCost;

    const payload: OrderNotificationPayload = {
      orderId,
      orderNumber,
      customerName: (
        typeof body?.customerName === 'string' && body.customerName.trim()
          ? body.customerName.trim()
          : addr.fullName.trim()
      ).slice(0, 140),
      customerEmail: (req.authUser?.email || '').slice(0, 160),
      shippingAddress: {
        fullName: addr.fullName.trim().slice(0, 140),
        line1: addr.line1.trim().slice(0, 220),
        city: addr.city.trim().slice(0, 100),
        postalCode: addr.postalCode.trim().slice(0, 30),
        country: addr.country.trim().slice(0, 80),
        phone: typeof addr.phone === 'string' ? addr.phone.trim().slice(0, 40) : '',
      },
      items,
      subtotal,
      shippingCost,
      total,
      paymentStatus: body?.paymentStatus === 'Pagado' ? 'Pagado' : 'Pendiente',
    };

    orderPayloadCache.set(orderId, payload);

    try {
      const result = await sendOrderNotificationEmail(payload);
      res.json(result);
    } catch (err) {
      console.error('Order notification email error:', err);
      res.status(502).json({
        sent: false,
        configured: isEmailConfigured(),
        message: 'No se pudo enviar el correo de notificación.',
      });
    }
  });

  // Protected image upload endpoint (Vercel Blob in prod, safe local /uploads fallback in dev)
  app.post(
    '/api/upload',
    requireAdmin,
    upload.single('file'),
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const file = req.file;
        if (!file) {
          res.status(400).json({ error: 'MISSING_FILE', message: 'Selecciona una imagen.' });
          return;
        }
        const ext = ALLOWED_IMAGE_MIMES[file.mimetype];
        if (!ext || !hasValidImageMagicBytes(file.buffer, file.mimetype)) {
          res.status(400).json({
            error: 'INVALID_IMAGE',
            message: 'Formato no permitido. Usa JPG, PNG, WebP o AVIF válidos.',
          });
          return;
        }

        const safeName = `${crypto.randomUUID()}${ext}`;

        if (process.env.BLOB_READ_WRITE_TOKEN) {
          const blob = await put(`posters/${safeName}`, file.buffer, {
            access: 'public',
            contentType: file.mimetype,
            token: process.env.BLOB_READ_WRITE_TOKEN,
          });
          res.json({ url: blob.url, storage: 'vercel-blob' });
          return;
        }

        if (!fs.existsSync(UPLOADS_DIR)) {
          fs.mkdirSync(UPLOADS_DIR, { recursive: true });
        }
        const targetPath = path.resolve(UPLOADS_DIR, safeName);
        if (!targetPath.startsWith(UPLOADS_DIR + path.sep)) {
          res.status(400).json({ error: 'INVALID_PATH' });
          return;
        }
        fs.writeFileSync(targetPath, file.buffer);
        res.json({ url: `/uploads/${safeName}`, storage: 'local-uploads' });
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Upload failed';
        res.status(500).json({ error: 'UPLOAD_FAILED', message: msg });
      }
    }
  );

  // Create Stripe Checkout Session
  app.post('/api/checkout/create-session', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const stripe = getStripeClient();
    if (!stripe) {
      res.status(503).json({
        error: 'STRIPE_NOT_CONFIGURED',
        message:
          'STRIPE_SECRET_KEY no está configurada en las variables de entorno. Añádela para procesar pagos reales con Stripe.',
      });
      return;
    }

    const body = req.body as {
      orderId?: string;
      orderNumber?: string;
      shippingCost?: number;
      items?: Array<{
        productId: string;
        name: string;
        size: string;
        price: number;
        quantity: number;
      }>;
    };

    const orderId = typeof body.orderId === 'string' ? body.orderId.trim() : '';
    const orderNumber = typeof body.orderNumber === 'string' ? body.orderNumber.trim() : '';
    const items = Array.isArray(body.items) ? body.items : [];
    const shippingCost =
      typeof body.shippingCost === 'number' && Number.isFinite(body.shippingCost) && body.shippingCost >= 0
        ? Math.min(body.shippingCost, 500)
        : 0;

    if (!orderId || !/^[a-zA-Z0-9_-]{1,128}$/.test(orderId) || items.length === 0 || items.length > 50) {
      res.status(400).json({ error: 'INVALID_CHECKOUT_PAYLOAD', message: 'Datos de pedido inválidos.' });
      return;
    }

    const lineItems: Stripe.Checkout.SessionCreateParams.LineItem[] = [];
    for (const item of items) {
      if (
        !item ||
        typeof item.name !== 'string' ||
        typeof item.price !== 'number' ||
        !Number.isFinite(item.price) ||
        item.price <= 0 ||
        typeof item.quantity !== 'number' ||
        !Number.isInteger(item.quantity) ||
        item.quantity < 1 ||
        item.quantity > 50
      ) {
        res.status(400).json({ error: 'INVALID_LINE_ITEM', message: 'Artículo inválido en el carrito.' });
        return;
      }

      lineItems.push({
        quantity: item.quantity,
        price_data: {
          currency: 'eur',
          unit_amount: Math.round(item.price * 100),
          product_data: {
            name: item.name.slice(0, 120),
            description: `Póster ${String(item.size || '32 × 45 cm').slice(0, 60)}`,
          },
        },
      });
    }

    if (shippingCost > 0) {
      lineItems.push({
        quantity: 1,
        price_data: {
          currency: 'eur',
          unit_amount: Math.round(shippingCost * 100),
          product_data: {
            name: 'Envío protegido en tubo rígido',
          },
        },
      });
    }

    try {
      const baseUrl = resolveBaseUrl(req);
      const session = await stripe.checkout.sessions.create({
        mode: 'payment',
        customer_email: req.authUser?.email || undefined,
        line_items: lineItems,
        metadata: {
          orderId,
          orderNumber,
          userId: req.authUser?.uid || '',
        },
        success_url: `${baseUrl}/checkout/success?session_id={CHECKOUT_SESSION_ID}&order_id=${encodeURIComponent(orderId)}`,
        cancel_url: `${baseUrl}/checkout/cancel?order_id=${encodeURIComponent(orderId)}`,
      });

      res.json({ sessionId: session.id, url: session.url });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Stripe error';
      res.status(500).json({ error: 'STRIPE_SESSION_FAILED', message: msg });
    }
  });

  // Verify Stripe Checkout Session status
  app.get('/api/checkout/session-status', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const sessionId = typeof req.query.session_id === 'string' ? req.query.session_id.trim() : '';
    if (!/^cs_[a-zA-Z0-9_]+$/.test(sessionId)) {
      res.status(400).json({ error: 'INVALID_SESSION_ID' });
      return;
    }

    const stripe = getStripeClient();
    if (!stripe) {
      res.status(503).json({ error: 'STRIPE_NOT_CONFIGURED' });
      return;
    }

    try {
      const session = await stripe.checkout.sessions.retrieve(sessionId);
      if (session.metadata?.userId && session.metadata.userId !== req.authUser?.uid) {
        res.status(403).json({ error: 'FORBIDDEN' });
        return;
      }
      const cached = verifiedSessions.get(session.id);
      const effectivePaymentStatus = cached?.paymentStatus || session.payment_status;
      const orderId = session.metadata?.orderId || '';
      if (effectivePaymentStatus === 'paid' && orderId) {
        const cachedOrder = orderPayloadCache.get(orderId);
        if (cachedOrder) {
          void sendOrderNotificationEmail({
            ...cachedOrder,
            paymentStatus: 'Pagado',
          }).catch((err) => console.error('Order confirmation email failed:', err));
        }
      }
      res.json({
        sessionId: session.id,
        status: session.status,
        paymentStatus: effectivePaymentStatus,
        amountTotal: (session.amount_total ?? 0) / 100,
        orderId,
        orderNumber: session.metadata?.orderNumber || '',
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to retrieve session';
      res.status(500).json({ error: 'STRIPE_RETRIEVE_FAILED', message: msg });
    }
  });

  // SEO robots.txt
  app.get('/robots.txt', (req: Request, res: Response) => {
    const baseUrl = resolveBaseUrl(req);
    res.type('text/plain');
    res.send(
      [
        'User-agent: *',
        'Allow: /',
        'Disallow: /admin',
        'Disallow: /cuenta',
        'Disallow: /checkout',
        'Disallow: /api/',
        `Sitemap: ${baseUrl}/sitemap.xml`,
      ].join('\n')
    );
  });

  // SEO sitemap.xml
  app.get('/sitemap.xml', (req: Request, res: Response) => {
    const baseUrl = resolveBaseUrl(req);
    const urls = [
      '/',
      '/posters',
      '/posters/la-pantera',
      '/posters/yung-beef',
      '/posters/jay-wheeler',
      '/posters/clarent',
      '/posters/beny-jr',
      '/posters/dano',
      '/posters/juicy-bae',
      '/posters/lia-kali',
      '/posters/dellafuente',
      '/posters/rosalia',
      '/posters/hoke',
    ];
    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls
  .map(
    (u) => `  <url>
    <loc>${baseUrl}${u}</loc>
    <changefreq>weekly</changefreq>
  </url>`
  )
  .join('\n')}
</urlset>`;
    res.type('application/xml');
    res.send(xml);
  });

  return app;
}
