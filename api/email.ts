import nodemailer from 'nodemailer';

export interface OrderNotificationItem {
  productId: string;
  name: string;
  artistName?: string;
  size: string;
  price: number;
  quantity: number;
}

export interface OrderNotificationShipping {
  fullName: string;
  line1: string;
  city: string;
  postalCode: string;
  country: string;
  phone?: string;
}

export interface OrderNotificationPayload {
  orderId: string;
  orderNumber: string;
  customerName: string;
  customerEmail: string;
  shippingAddress: OrderNotificationShipping;
  items: OrderNotificationItem[];
  subtotal: number;
  shippingCost: number;
  total: number;
  paymentStatus: 'Pendiente' | 'Pagado';
}

const DEFAULT_RECIPIENT = 'javii.designs.pedios@gmail.com';
const DEFAULT_PUBLIC_APP_URL =
  'https://ais-pre-7qrrgoq7stesaevqorllcl-213533111059.europe-west2.run.app';
const notifiedOrderStages = new Set<string>();

export function resolveNotificationRecipient(): string {
  const raw = (process.env.ORDER_NOTIFICATION_EMAIL || DEFAULT_RECIPIENT).trim();
  return raw.replace(/^@+/, '') || DEFAULT_RECIPIENT;
}

export function resolveBrandLogoUrl(env: NodeJS.ProcessEnv = process.env): string {
  const explicitLogo = env.BRAND_LOGO_URL?.trim();
  if (explicitLogo && /^https?:\/\//i.test(explicitLogo)) {
    return explicitLogo;
  }
  const appUrl = env.APP_URL?.trim();
  const vercelUrl = env.VERCEL_PROJECT_PRODUCTION_URL?.trim() || env.VERCEL_URL?.trim();
  const baseRaw =
    (appUrl && /^https?:\/\//i.test(appUrl) ? appUrl : '') ||
    (vercelUrl ? `https://${vercelUrl.replace(/^https?:\/\//i, '')}` : '') ||
    DEFAULT_PUBLIC_APP_URL;
  return `${baseRaw.replace(/\/+$/, '')}/logo-j2.png`;
}

export function isEmailConfigured(): boolean {
  const hasResend = Boolean(process.env.RESEND_API_KEY?.trim());
  const hasSmtp = Boolean(process.env.SMTP_USER?.trim() && process.env.SMTP_PASS?.trim());
  return hasResend || hasSmtp;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatEur(amount: number): string {
  return `${amount.toFixed(2).replace('.', ',')} €`;
}

export function buildOrderEmailContent(payload: OrderNotificationPayload): {
  subject: string;
  text: string;
  html: string;
} {
  const statusTag = payload.paymentStatus === 'Pagado' ? 'PAGADO' : 'NUEVO PEDIDO';
  const subject = `[${statusTag}] Pedido ${payload.orderNumber} — ${formatEur(payload.total)} (@javii.designs)`;

  const itemLinesText = payload.items
    .map(
      (item) =>
        `- ${item.quantity}x ${item.name}${item.artistName ? ` (${item.artistName})` : ''} | Tamaño: ${item.size} | ${formatEur(item.price * item.quantity)}`
    )
    .join('\n');

  const text = [
    `Nuevo pedido recibido en @javii.designs`,
    `Estado del pago: ${payload.paymentStatus}`,
    `Número de pedido: ${payload.orderNumber} (ID: ${payload.orderId})`,
    ``,
    `CLIENTE:`,
    `Nombre: ${payload.customerName}`,
    `Email: ${payload.customerEmail || 'No indicado'}`,
    ``,
    `DIRECCIÓN DE ENVÍO:`,
    `Destinatario: ${payload.shippingAddress.fullName}`,
    `Dirección: ${payload.shippingAddress.line1}`,
    `CP / Ciudad: ${payload.shippingAddress.postalCode} ${payload.shippingAddress.city}`,
    `País: ${payload.shippingAddress.country}`,
    payload.shippingAddress.phone ? `Teléfono: ${payload.shippingAddress.phone}` : null,
    ``,
    `PÓSTERS:`,
    itemLinesText,
    ``,
    `Subtotal: ${formatEur(payload.subtotal)}`,
    `Envío en tubo rígido: ${payload.shippingCost === 0 ? 'Gratis' : formatEur(payload.shippingCost)}`,
    `TOTAL: ${formatEur(payload.total)}`,
  ]
    .filter((line) => line !== null)
    .join('\n');

  const itemRowsHtml = payload.items
    .map(
      (item) => `
      <tr>
        <td style="padding:10px 8px;border-bottom:1px solid #26262a;color:#f5f5f4;font-size:14px;">
          <strong>${item.quantity}×</strong> ${escapeHtml(item.name)}
          ${item.artistName ? `<div style="color:#a1a1aa;font-size:12px;">${escapeHtml(item.artistName)}</div>` : ''}
        </td>
        <td style="padding:10px 8px;border-bottom:1px solid #26262a;color:#d4d4d8;font-size:13px;">${escapeHtml(item.size)}</td>
        <td style="padding:10px 8px;border-bottom:1px solid #26262a;color:#ffffff;font-size:14px;text-align:right;font-weight:600;">${escapeHtml(formatEur(item.price * item.quantity))}</td>
      </tr>`
    )
    .join('');

  const logoUrl = escapeHtml(resolveBrandLogoUrl());

  const html = `
  <div style="background:#050505;color:#f5f5f4;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;padding:28px 16px;">
    <div style="max-width:600px;margin:0 auto;background:#0e0e11;border:1px solid #26262a;border-radius:16px;padding:28px;">
      <table style="width:100%;border-collapse:collapse;border-bottom:1px solid #26262a;margin-bottom:20px;">
        <tr>
          <td style="padding:0 0 16px;vertical-align:middle;">
            <img src="${logoUrl}" alt="J2" width="56" height="50" style="display:block;width:56px;height:auto;border:0;margin-bottom:8px;" />
            <h1 style="margin:0;font-size:20px;color:#ffffff;">Pedido ${escapeHtml(payload.orderNumber)}</h1>
          </td>
          <td style="padding:0 0 16px;text-align:right;vertical-align:middle;">
            <span style="display:inline-block;padding:6px 12px;border-radius:8px;font-size:12px;font-weight:700;background:${
              payload.paymentStatus === 'Pagado' ? '#ffffff' : '#27272a'
            };color:${payload.paymentStatus === 'Pagado' ? '#050505' : '#ffffff'};">
              ${escapeHtml(payload.paymentStatus)}
            </span>
          </td>
        </tr>
      </table>

      <h2 style="font-size:13px;text-transform:uppercase;letter-spacing:0.06em;color:#a1a1aa;margin:0 0 8px;">Cliente</h2>
      <p style="margin:0 0 18px;font-size:14px;line-height:1.6;color:#f5f5f4;">
        <strong>${escapeHtml(payload.customerName)}</strong><br/>
        ${escapeHtml(payload.customerEmail || 'Sin email')}
      </p>

      <h2 style="font-size:13px;text-transform:uppercase;letter-spacing:0.06em;color:#a1a1aa;margin:0 0 8px;">Dirección de envío</h2>
      <p style="margin:0 0 22px;font-size:14px;line-height:1.6;color:#f5f5f4;">
        ${escapeHtml(payload.shippingAddress.fullName)}<br/>
        ${escapeHtml(payload.shippingAddress.line1)}<br/>
        ${escapeHtml(payload.shippingAddress.postalCode)} ${escapeHtml(payload.shippingAddress.city)} (${escapeHtml(payload.shippingAddress.country)})
        ${payload.shippingAddress.phone ? `<br/>Tel: ${escapeHtml(payload.shippingAddress.phone)}` : ''}
      </p>

      <h2 style="font-size:13px;text-transform:uppercase;letter-spacing:0.06em;color:#a1a1aa;margin:0 0 8px;">Artículos</h2>
      <table style="width:100%;border-collapse:collapse;margin-bottom:20px;">
        <thead>
          <tr>
            <th style="text-align:left;padding:8px;border-bottom:1px solid #3f3f46;color:#a1a1aa;font-size:12px;">Póster</th>
            <th style="text-align:left;padding:8px;border-bottom:1px solid #3f3f46;color:#a1a1aa;font-size:12px;">Tamaño</th>
            <th style="text-align:right;padding:8px;border-bottom:1px solid #3f3f46;color:#a1a1aa;font-size:12px;">Importe</th>
          </tr>
        </thead>
        <tbody>${itemRowsHtml}</tbody>
      </table>

      <div style="border-top:1px solid #26262a;padding-top:14px;font-size:14px;">
        <div style="display:flex;justify-content:space-between;color:#a1a1aa;margin-bottom:6px;">
          <span>Subtotal</span>
          <span>${escapeHtml(formatEur(payload.subtotal))}</span>
        </div>
        <div style="display:flex;justify-content:space-between;color:#a1a1aa;margin-bottom:10px;">
          <span>Envío en tubo rígido</span>
          <span>${payload.shippingCost === 0 ? 'Gratis' : escapeHtml(formatEur(payload.shippingCost))}</span>
        </div>
        <div style="display:flex;justify-content:space-between;color:#ffffff;font-size:17px;font-weight:700;">
          <span>Total</span>
          <span>${escapeHtml(formatEur(payload.total))}</span>
        </div>
      </div>

      <p style="margin:22px 0 0;font-size:11px;color:#71717a;">ID interno: ${escapeHtml(payload.orderId)}</p>
    </div>
  </div>`;

  return { subject, text, html };
}

export async function sendOrderNotificationEmail(
  payload: OrderNotificationPayload
): Promise<{ sent: boolean; configured: boolean; provider?: string }> {
  const dedupeKey = `${payload.orderId}:${payload.paymentStatus}`;
  if (notifiedOrderStages.has(dedupeKey)) {
    return { sent: true, configured: isEmailConfigured(), provider: 'cached' };
  }

  const recipient = resolveNotificationRecipient();
  const { subject, text, html } = buildOrderEmailContent(payload);

  const resendKey = process.env.RESEND_API_KEY?.trim();
  if (resendKey) {
    const from = process.env.EMAIL_FROM?.trim() || 'Pedidos @javii.designs <onboarding@resend.dev>';
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${resendKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from,
        to: [recipient],
        reply_to: payload.customerEmail || undefined,
        subject,
        text,
        html,
      }),
    });
    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`Resend error (${res.status}): ${errText}`);
    }
    notifiedOrderStages.add(dedupeKey);
    return { sent: true, configured: true, provider: 'resend' };
  }

  const smtpUser = process.env.SMTP_USER?.trim();
  const smtpPass = process.env.SMTP_PASS?.trim();
  if (smtpUser && smtpPass) {
    const port = Number(process.env.SMTP_PORT || '465');
    const host = process.env.SMTP_HOST?.trim() || 'smtp.gmail.com';
    const transporter = nodemailer.createTransport({
      host,
      port: Number.isFinite(port) ? port : 465,
      secure: port === 465,
      auth: {
        user: smtpUser,
        pass: smtpPass,
      },
    });
    await transporter.sendMail({
      from: process.env.EMAIL_FROM?.trim() || `"@javii.designs Pedidos" <${smtpUser}>`,
      to: recipient,
      replyTo: payload.customerEmail || undefined,
      subject,
      text,
      html,
    });
    notifiedOrderStages.add(dedupeKey);
    return { sent: true, configured: true, provider: 'smtp' };
  }

  return { sent: false, configured: false };
}
