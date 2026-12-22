import { Schema, model, type Model, type Types } from 'mongoose';

import { baseSchemaOptions } from './schema-options.js';
import {
  CURRENCY,
  ORDER_STATUSES,
  PAYMENT_STATUSES,
  type Currency,
  type MoneyMinorUnits,
  type OrderStatus,
  type PaymentStatus,
} from '../types/domain.js';

export interface OrderItem {
  listing: Types.ObjectId;
  title: string;
  slug?: string;
  image?: string;
  /** Immutable seller snapshot; absent on orders created before Phase 10. */
  seller?: Types.ObjectId;
  unitPrice: MoneyMinorUnits;
  quantity: number;
  lineTotal: MoneyMinorUnits;
}

export interface OrderStatusEntry {
  status: OrderStatus;
  at: Date;
  note?: string;
  changedBy?: Types.ObjectId;
}

export interface DeliveryAddress {
  recipient: string;
  phone: string;
  address: string;
  division?: string;
  district?: string;
}

export interface OrderDocument {
  orderNumber: string;
  buyer: Types.ObjectId;
  seller: Types.ObjectId;
  items: OrderItem[];
  subtotal: MoneyMinorUnits;
  deliveryFee: MoneyMinorUnits;
  totalAmount: MoneyMinorUnits;
  deliveryAddress: DeliveryAddress;
  buyerMessage?: string;
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  statusHistory: OrderStatusEntry[];
  currency: Currency;
  createdAt: Date;
  updatedAt: Date;
}

const orderItemSchema = new Schema<OrderItem>(
  {
    listing: { type: Schema.Types.ObjectId, ref: 'Listing', required: true },
    title: { type: String, required: true, trim: true, maxlength: 150 },
    slug: { type: String, trim: true, maxlength: 180 },
    image: { type: String, trim: true, maxlength: 2048 },
    seller: { type: Schema.Types.ObjectId, ref: 'AuthUser' },
    unitPrice: { type: Number, required: true, min: 0, validate: Number.isInteger },
    quantity: { type: Number, required: true, min: 1, validate: Number.isInteger },
    lineTotal: { type: Number, required: true, min: 0, validate: Number.isInteger },
  },
  { _id: false },
);

const statusHistorySchema = new Schema<OrderStatusEntry>(
  {
    status: { type: String, enum: ORDER_STATUSES, required: true },
    at: { type: Date, required: true, default: () => new Date() },
    note: { type: String, trim: true, maxlength: 500 },
    changedBy: { type: Schema.Types.ObjectId, ref: 'AuthUser' },
  },
  { _id: false },
);

const deliveryAddressSchema = new Schema<DeliveryAddress>(
  {
    recipient: { type: String, required: true, trim: true, maxlength: 100 },
    phone: { type: String, required: true, trim: true, maxlength: 30 },
    address: { type: String, required: true, trim: true, maxlength: 300 },
    division: { type: String, trim: true, maxlength: 100 },
    district: { type: String, trim: true, maxlength: 100 },
  },
  { _id: false },
);

const orderSchema = new Schema<OrderDocument>(
  {
    orderNumber: { type: String, required: true, trim: true, unique: true, maxlength: 64 },
    buyer: { type: Schema.Types.ObjectId, ref: 'AuthUser', required: true },
    seller: { type: Schema.Types.ObjectId, ref: 'AuthUser', required: true },
    items: { type: [orderItemSchema], required: true },
    subtotal: { type: Number, required: true, min: 0, validate: Number.isInteger },
    deliveryFee: { type: Number, required: true, min: 0, default: 0, validate: Number.isInteger },
    totalAmount: { type: Number, required: true, min: 0, validate: Number.isInteger },
    deliveryAddress: { type: deliveryAddressSchema, required: true },
    buyerMessage: { type: String, trim: true, maxlength: 500 },
    status: { type: String, enum: ORDER_STATUSES, default: 'PENDING', required: true },
    paymentStatus: { type: String, enum: PAYMENT_STATUSES, default: 'PENDING', required: true },
    statusHistory: { type: [statusHistorySchema], default: [] },
    currency: { type: String, enum: [CURRENCY], default: CURRENCY, required: true },
  },
  { ...baseSchemaOptions, collection: 'orders' },
);

/** Totals are recomputed from snapshotted items; client totals are never trusted. */
orderSchema.pre('validate', function () {
  const lineSum = this.items.reduce((sum, item) => sum + item.lineTotal, 0);
  if (this.items.some((item) => item.lineTotal !== item.unitPrice * item.quantity)) {
    throw new Error('Order item lineTotal must equal unitPrice × quantity');
  }
  if (lineSum !== this.subtotal) {
    throw new Error('Order subtotal must equal the sum of line totals');
  }
  if (this.totalAmount !== this.subtotal + this.deliveryFee) {
    throw new Error('Order totalAmount must equal subtotal + deliveryFee');
  }
});

orderSchema.index({ buyer: 1, createdAt: -1 });
orderSchema.index({ seller: 1, createdAt: -1 });
orderSchema.index({ status: 1, createdAt: -1 });
orderSchema.index({ paymentStatus: 1, createdAt: -1 });
orderSchema.index({ buyer: 1, status: 1 });

export const OrderModel: Model<OrderDocument> = model<OrderDocument>('Order', orderSchema);
