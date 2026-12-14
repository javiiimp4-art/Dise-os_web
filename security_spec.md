# Firestore Security Rules Specification

## 1. Data Invariants
1. Public catalog documents (`artists`, `products`) can only be created, updated, or deleted by verified administrators (`isAdmin()`).
2. Unauthenticated or non-admin users can never list unavailable/draft products (`resource.data.available == true`) or read other users' profiles or orders.
3. A user creating `/users/{userId}` can only set `uid == request.auth.uid`, `role == 'customer'`, and server timestamps (`createdAt == request.time`, `updatedAt == request.time`), and can never elevate their own `role`.
4. An order `/orders/{orderId}` can only be created by an authenticated verified user (`userId == request.auth.uid`) with initial `status == 'Pendiente'` and `paymentStatus == 'pending'`.
5. Only administrators can transition order statuses to `Preparando`, `Enviado`, `Completado`, or `Cancelado`. Customers can only read their own orders or cancel their own `Pendiente` order, or record a verified checkout `stripeSessionId` while `paymentStatus == 'pending'`.
6. Order line items `/orders/{orderId}/items/{itemId}` validate parent order ownership via `get()` (Master Gate) and enforce immutable snapshots after creation.

## 2. Adversarial Payloads Blocked ("Dirty Dozen")
1. Unauthenticated create on `/artists/hacked`: `PERMISSION_DENIED`
2. Non-admin customer creating a product on `/products/fake`: `PERMISSION_DENIED`
3. Customer creating `/users/{uid}` with `role: 'admin'` (Privilege Escalation): `PERMISSION_DENIED`
4. Customer updating `/users/{uid}` changing `role` to `'admin'`: `PERMISSION_DENIED`
5. Customer reading another user's profile `/users/other-uid` (PII leak): `PERMISSION_DENIED`
6. Customer creating `/orders/{id}` with `userId` belonging to another user: `PERMISSION_DENIED`
7. Customer creating `/orders/{id}` with `paymentStatus: 'paid'` directly: `PERMISSION_DENIED`
8. Customer updating `/orders/{id}` to `status: 'Completado'`: `PERMISSION_DENIED`
9. Unauthenticated list on `/orders` without user scope: `PERMISSION_DENIED`
10. Document ID exceeding 128 chars or containing invalid characters (`../evil`): `PERMISSION_DENIED`
11. Shadow field injection (`extraField: true`) on `/users/{uid}` or `/orders/{orderId}`: `PERMISSION_DENIED`
12. Client-forged `createdAt` timestamp not matching `request.time`: `PERMISSION_DENIED`
