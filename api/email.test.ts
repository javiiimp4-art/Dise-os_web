import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildOrderEmailContent,
  resolveNotificationRecipient,
} from './email.js';

test('resolveNotificationRecipient defaults to javii.designs.pedios@gmail.com and strips leading @', () => {
  const prev = process.env.ORDER_NOTIFICATION_EMAIL;
  try {
    delete process.env.ORDER_NOTIFICATION_EMAIL;
    assert.equal(resolveNotificationRecipient(), 'javii.designs.pedios@gmail.com');

    process.env.ORDER_NOTIFICATION_EMAIL = '@javii.designs.pedios@gmail.com';
    assert.equal(resolveNotificationRecipient(), 'javii.designs.pedios@gmail.com');
  } finally {
    if (prev === undefined) {
      delete process.env.ORDER_NOTIFICATION_EMAIL;
    } else {
      process.env.ORDER_NOTIFICATION_EMAIL = prev;
    }
  }
});

test('buildOrderEmailContent includes full order details and escapes HTML input safely', () => {
  const { subject, text, html } = buildOrderEmailContent({
    orderId: 'ord_123',
    orderNumber: 'SRA3-20261216-ABCD',
    customerName: 'Ana <script>alert(1)</script>',
    customerEmail: 'ana@example.com',
    shippingAddress: {
      fullName: 'Ana López',
      line1: 'Calle Mayor 12 & 3º',
      city: 'Madrid',
      postalCode: '28001',
      country: 'España',
      phone: '+34 600 111 222',
    },
    items: [
      {
        productId: 'p1',
        name: 'La Pantera — Filipenses Tour 2027',
        artistName: 'La Pantera',
        size: '32 × 45 cm',
        price: 10,
        quantity: 2,
      },
    ],
    subtotal: 20,
    shippingCost: 4.9,
    total: 24.9,
    paymentStatus: 'Pendiente',
  });

  assert.match(subject, /SRA3-20261216-ABCD/);
  assert.match(subject, /24,90 €/);
  assert.match(text, /La Pantera — Filipenses Tour 2027/);
  assert.match(text, /32 × 45 cm/);
  assert.match(text, /\+34 600 111 222/);
  assert.match(text, /28001 Madrid/);

  assert.equal(html.includes('<script>'), false);
  assert.match(html, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
  assert.match(html, /Calle Mayor 12 &amp; 3º/);
});
