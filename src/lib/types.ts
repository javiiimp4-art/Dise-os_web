export type UserRole = 'customer' | 'admin';

export type OrderStatus =
  | 'Pendiente'
  | 'Pagado'
  | 'Preparando'
  | 'Enviado'
  | 'Completado'
  | 'Cancelado';

export type PaymentStatus = 'pending' | 'paid' | 'failed' | 'refunded';

export interface Artist {
  id: string;
  name: string;
  slug: string;
  image?: string;
  description?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Product {
  id: string;
  name: string;
  slug: string;
  artistId: string;
  artistName: string;
  artistSlug: string;
  creatorHandle?: string;
  category?: string;
  tags?: string[];
  description?: string;
  price: number;
  image: string;
  size: string;
  stock: number;
  available: boolean;
  shopifyProductId?: string;
  shopifyVariantId?: string;
  shopifyHandle?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ShippingAddress {
  fullName: string;
  line1: string;
  city: string;
  postalCode: string;
  country: string;
  phone?: string;
}

export interface UserProfile {
  uid: string;
  name: string;
  email: string;
  role: UserRole;
  shippingAddress?: ShippingAddress;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CartItem {
  productId: string;
  name: string;
  slug: string;
  artistName: string;
  artistSlug: string;
  image: string;
  size: string;
  price: number;
  quantity: number;
  stock: number;
  shopifyVariantId?: string;
}

export interface OrderItem {
  id?: string;
  orderId: string;
  productId: string;
  productName: string;
  productSlug: string;
  artistName: string;
  artistSlug: string;
  image: string;
  size: string;
  quantity: number;
  price: number;
}

export interface Order {
  id: string;
  orderNumber: string;
  userId: string;
  customerEmail: string;
  customerName: string;
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  stripeSessionId?: string;
  subtotal: number;
  shippingCost: number;
  total: number;
  itemCount: number;
  shippingAddress: ShippingAddress;
  createdAt?: unknown;
  updatedAt?: unknown;
  items?: OrderItem[];
}
