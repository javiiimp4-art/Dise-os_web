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
    res.json({
      stripeConfigured: Boolean(process.env.STRIPE_SECRET_KEY),
      webhookConfigured: Boolean(process.env.STRIPE_WEBHOOK_SECRET),
      blobConfigured: Boolean(process.env.BLOB_READ_WRITE_TOKEN),
      emailConfigured: isEmailConfigured(),
    });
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
