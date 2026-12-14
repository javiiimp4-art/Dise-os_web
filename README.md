# Javii.desings — Tienda Online de Pósters de Diseño Gráfico

Tienda online minimalista y editorial construida con **React + TypeScript + Tailwind CSS + Express + Firebase (Firestore & Auth) + Stripe Checkout + Vercel Blob**, preparada para desplegar directamente mediante **GitHub → Vercel**.

---

## Arquitectura del proyecto

```text
├── api/
│   ├── app.ts                # Backend Express (Stripe Checkout, Webhooks, Upload, SEO)
│   └── index.ts              # Adaptador Serverless para Vercel (/api/*)
├── src/
│   ├── components/
│   │   ├── CartDrawer.tsx    # Cesta lateral persistente con cálculo de envío
│   │   ├── ErrorBoundary.tsx
│   │   ├── Footer.tsx
│   │   ├── Header.tsx        # Cabecera 3 zonas + buscador + menú móvil
│   │   ├── PosterCard.tsx    # Tarjeta de póster con metadatos limpios
│   │   └── SRA3PosterFrame.tsx # Marco blanco SRA3 (object-fit: contain) + efecto 3D sutil
│   ├── context/
│   │   ├── AuthContext.tsx   # Firebase Auth (Google, Email/Password, Recuperación)
│   │   └── StoreContext.tsx  # Catálogo dinámico Firestore + cesta persistente
│   ├── lib/
│   │   ├── firebase.ts       # Inicialización de Firebase SDK + testConnection
│   │   ├── seedData.ts       # Artistas iniciales y pósters base de demostración
│   │   ├── seo.ts            # Títulos y metadatos Open Graph por ruta
│   │   ├── storeUtils.ts     # Lógica pura (filtros, totales, slugs, tilt)
│   │   └── types.ts          # Modelos TypeScript (Artist, Product, User, Order)
│   ├── pages/
│   │   ├── AccountPage.tsx   # Login, registro, recuperación, perfil e historial
│   │   ├── AdminPage.tsx     # Panel /admin (Productos, Artistas, Pedidos, Subida)
│   │   ├── ArtistsIndexPage.tsx
│   │   ├── CheckoutCancelPage.tsx
│   │   ├── CheckoutPage.tsx
│   │   ├── CheckoutSuccessPage.tsx
│   │   ├── ProductDetailPage.tsx
│   │   └── StorefrontPage.tsx
│   └── App.tsx
├── firebase-applet-config.json
├── firebase-blueprint.json
├── firestore.rules           # Reglas de seguridad Firestore endurecidas
├── server.ts                 # Servidor local/Node (Express + Vite en puerto 3000)
├── vercel.json               # Enrutamiento SPA + API para Vercel
└── .env.example
```

---

## 1. Instalación local

Requisitos previos: **Node.js 20+** y **npm**.

```bash
git clone <TU_REPOSITORIO_GITHUB>
cd <TU_CARPETA>
npm install
```

---

## 2. Ejecutar el proyecto localmente

```bash
cp .env.example .env
npm run dev
```

La aplicación y la API arrancan juntas en **`http://localhost:3000`**.

Para verificar compilación de producción antes de subir cambios:

```bash
npm run lint
npm run build
```

---

## 3. Variables de entorno

Copia `.env.example` a `.env` para desarrollo local y añade estas mismas variables en Vercel:

| Variable | Obligatoria | Descripción |
| --- | --- | --- |
| `APP_URL` | Sí (prod) | URL pública de tu tienda (ej. `https://tu-tienda.vercel.app`) |
| `ADMIN_EMAIL` | Sí | Correo del administrador principal (por defecto `javiii.mp4@gmail.com`) |
| `STRIPE_SECRET_KEY` | Sí (pagos) | Clave secreta de Stripe (`sk_test_...` o `sk_live_...`) |
| `STRIPE_WEBHOOK_SECRET` | Sí (webhooks) | Secreto de firma del webhook de Stripe (`whsec_...`) |
| `BLOB_READ_WRITE_TOKEN` | Sí (Vercel) | Token de almacenamiento **Vercel Blob** para subir imágenes en producción |

> **Seguridad:** Nunca subas el archivo `.env` a GitHub ni expongas `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` o `BLOB_READ_WRITE_TOKEN` en variables del navegador (`VITE_*`).

---

## 4. Base de datos (Firebase Firestore)

La tienda utiliza **Firebase Firestore** con las colecciones definidas en `firebase-blueprint.json` y protegidas por `firestore.rules`:

- `artists`: Artistas/categorías dinámicas (`name`, `slug`, `image`, `description`).
- `products`: Pósters (`name`, `slug`, `artistId`, `artistName`, `artistSlug`, `category`, `tags`, `description`, `price`, `image`, `size`, `stock`, `available`).
- `users`: Perfiles privados y dirección de envío por usuario (`uid`, `role`, `shippingAddress`).
- `orders` + `orders/{orderId}/items`: Pedidos y sus líneas de producto con estado (`Pendiente`, `Pagado`, `Preparando`, `Enviado`, `Completado`, `Cancelado`) y `paymentStatus`.
- `admins`: Registro opcional de UIDs adicionales con rol administrador.

### Desplegar o actualizar las reglas de Firestore

Si cambias `firestore.rules` o utilizas tu propio proyecto de Firebase:

```bash
npx firebase-tools login
npx firebase-tools deploy --only firestore:rules
```

Además, si utilizas un proyecto propio de Firebase, recuerda sustituir `firebase-applet-config.json` por la configuración web de tu proyecto (o mantener el aprovisionado por AI Studio).

---

## 5. Autenticación (Firebase Authentication)

El sistema soporta:
- **Inicio de sesión con Google** (activo por defecto).
- **Registro e inicio de sesión con Email/Contraseña + Recuperación de contraseña**.

### Activar Email y Contraseña en Firebase Console

1. Entra en [Firebase Console](https://console.firebase.google.com/) y abre tu proyecto.
2. Ve a **Authentication → Sign-in method**.
3. Pulsa **Add new provider → Email/Password**, actívalo y guarda.
4. En **Settings → Authorized domains**, añade tu dominio final de Vercel (ej. `tu-tienda.vercel.app`) para que Google Sign-In funcione en producción.

---

## 6. Almacenamiento de imágenes (Vercel Blob)

En Vercel el sistema de archivos es de solo lectura, por lo que las imágenes subidas desde `/admin` utilizan **Vercel Blob** en producción:

1. En el dashboard de tu proyecto en **Vercel**, ve a la pestaña **Storage**.
2. Pulsa **Create Database → Blob** y conéctalo al proyecto.
3. Vercel inyectará automáticamente la variable `BLOB_READ_WRITE_TOKEN`.
4. Al subir una imagen desde `/admin`, el backend valida tipo MIME, bytes reales del archivo y tamaño máximo (10 MB), la guarda en Vercel Blob y asocia la URL pública al póster sin modificar la imagen original.

*(En desarrollo local sin `BLOB_READ_WRITE_TOKEN`, el servidor guarda temporalmente las imágenes en `/uploads/` para que puedas probar la subida de inmediato).*

---

## 7. Configurar Stripe

1. Crea una cuenta en [Stripe](https://dashboard.stripe.com/).
2. En **Developers → API keys**, copia tu **Secret key** (`sk_test_...` para pruebas o `sk_live_...` para cobros reales).
3. Añádela como `STRIPE_SECRET_KEY` en `.env` (local) y en Vercel.

---

## 8. Configurar Webhooks de Stripe

### En producción (Vercel)
1. En Stripe Dashboard ve a **Developers → Webhooks → Add endpoint**.
2. Introduce la URL:
   `https://TU-DOMINIO.vercel.app/api/webhooks/stripe`
3. Selecciona el evento: **`checkout.session.completed`**.
4. Copia el **Signing secret** (`whsec_...`) y añádelo como `STRIPE_WEBHOOK_SECRET` en Vercel.

### En local (con Stripe CLI)
```bash
stripe listen --forward-to localhost:3000/api/webhooks/stripe
```
Copia el secreto `whsec_...` que imprime la CLI en tu `.env` local.

---

## 9. Crear el primer usuario administrador

1. El correo configurado en `ADMIN_EMAIL` (por defecto `javiii.mp4@gmail.com`) tiene acceso directo a `/admin` al iniciar sesión con su cuenta verificada (Google o Email verificado).
2. Si deseas cambiar el correo administrador:
   - Actualiza `ADMIN_EMAIL` en `.env` / Vercel.
   - Actualiza el correo en `src/lib/firebase.ts` y en `firestore.rules` (`isAdmin()`), y vuelve a desplegar las reglas.
3. Para dar acceso a otros administradores sin tocar el código, crea un documento en Firestore dentro de la colección `/admins/{uid_del_usuario}`.

---

## 10. Cómo añadir artistas y inicializar los datos base

1. Inicia sesión con tu cuenta de administrador y entra en **`/admin`**.
2. Si es la primera vez que abres la base de datos, pulsa **"Inicializar catálogo en Firestore"** para guardar los 4 artistas base (`Yung Beef`, `La Pantera`, `Gigi Wheeler`, `Benny Junior`).
3. En la pestaña **Artistas**, crea nuevos artistas con nombre y descripción opcional. Aparecerán automáticamente en el filtro **"Filtrar por artista"** y en `/artistas`.

---

## 11. Cómo añadir productos / pósters

1. En **`/admin` → Productos**:
2. Sube la imagen del póster (o pega la URL). El sistema conserva sus proporciones originales dentro de un marco blanco **SRA3 (32 × 45 cm)** usando `object-fit: contain`.
3. Completa nombre, artista, precio en euros, stock disponible, categoría y tags para búsqueda.
4. Pulsa **Publicar póster**. Si el stock llega a `0`, la tienda mostrará **"Agotado"** y bloqueará añadirlo a la cesta.

---

## 12. Subir a GitHub y desplegar en Vercel

### Paso 1: Subir el repositorio a GitHub
```bash
git init
git add .
git commit -m "feat: tienda online de posters SRA3 lista para produccion"
git branch -M main
git remote add origin https://github.com/TU-USUARIO/TU-REPO.git
git push -u origin main
```

### Paso 2: Conectar GitHub con Vercel
1. Entra en [vercel.com](https://vercel.com) e inicia sesión con GitHub.
2. Pulsa **Add New… → Project** y selecciona tu repositorio.
3. Framework Preset: **Vite** (Build Command: `npm run build`, Output Directory: `dist`). `vercel.json` ya enruta `/api/*`, `/robots.txt`, `/sitemap.xml` y las rutas SPA.
4. Añade las **Environment Variables** (`APP_URL`, `ADMIN_EMAIL`, `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `BLOB_READ_WRITE_TOKEN`).
5. Pulsa **Deploy**.

---

## 13. Checklist final de desarrollo a producción

- [ ] `npm run lint` y `npm run build` pasan sin errores.
- [ ] Dominio de Vercel añadido en **Firebase Auth → Authorized domains**.
- [ ] Método **Email/Password** activado en Firebase Auth (además de Google).
- [ ] Reglas `firestore.rules` desplegadas en el proyecto Firebase.
- [ ] **Vercel Blob** conectado (`BLOB_READ_WRITE_TOKEN` configurado).
- [ ] Clave real de **Stripe** (`STRIPE_SECRET_KEY`) y **Webhook** (`STRIPE_WEBHOOK_SECRET`) configurados.
- [ ] Catálogo inicializado desde `/admin` y revisado con stock real.
