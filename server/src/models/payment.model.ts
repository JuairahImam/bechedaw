import { Schema, model, type Model, type Types } from 'mongoose';

import { baseSchemaOptions } from './schema-options.js';
import {
  CURRENCY,
  PAYMENT_PROVIDERS,
  PAYMENT_STATUSES,
  type Currency,
  type MoneyMinorUnits,
  type PaymentProvider,
  type PaymentStatus,
} from '../types/domain.js';

/** Only explicitly allowed, non-sensitive fields from a provider response. */
export interface SafeProviderResponse {
  providerReference?: string;
  status?: string;
  amount?: string;
  currency?: string;
  failureCode?: string;
  failureMessage?: string;
}

export interface PaymentDocument {
  order: Types.ObjectId;
  buyer: Types.ObjectId;
  seller: Types.ObjectId;
  provider: PaymentProvider;
  transactionId: string;
  providerTransactionId?: string;
  amount: MoneyMinorUnits;
  currency: Currency;
  status: PaymentStatus;
  verifiedAt?: Date;
  refundState?: 'REQUESTING' | 'PROCESSING' | 'SUCCEEDED' | 'FAILED';
  refundReference?: string;
  refundRequestedAt?: Date;
  checkoutActive?: boolean;
  checkoutUrl?: string;
  checkoutSessionId?: string;
  failureReason?: string;
  providerResponse?: SafeProviderResponse;
  createdAt: Date;
  updatedAt: Date;
}

const providerResponseSchema = new Schema<SafeProviderResponse>(
  {
    providerReference: { type: String, trim: true, maxlength: 128 },
    status: { type: String, trim: true, maxlength: 64 },
    amount: { type: String, trim: true, maxlength: 64 },
    currency: { type: String, trim: true, maxlength: 16 },
    failureCode: { type: String, trim: true, maxlength: 64 },
    failureMessage: { type: String, trim: true, maxlength: 256 },
  },
  { _id: false },
);

const paymentSchema = new Schema<PaymentDocument>(
  {
    order: { type: Schema.Types.ObjectId, ref: 'Order', required: true },
    buyer: { type: Schema.Types.ObjectId, ref: 'AuthUser', required: true },
    seller: { type: Schema.Types.ObjectId, ref: 'AuthUser', required: true },
    provider: { type: String, enum: PAYMENT_PROVIDERS, required: true },
    transactionId: { type: String, required: true, trim: true, unique: true, maxlength: 128 },
    providerTransactionId: { type: String, trim: true, maxlength: 128 },
    amount: { type: Number, required: true, min: 0, validate: Number.isInteger },
    currency: { type: String, enum: [CURRENCY], default: CURRENCY, required: true },
    status: { type: String, enum: PAYMENT_STATUSES, default: 'PENDING', required: true },
    verifiedAt: { type: Date },
    refundState: { type: String, enum: ['REQUESTING', 'PROCESSING', 'SUCCEEDED', 'FAILED'] },
    refundReference: { type: String, trim: true, maxlength: 128 },
    refundRequestedAt: { type: Date },
    checkoutActive: { type: Boolean },
    checkoutUrl: { type: String, maxlength: 4096 },
    checkoutSessionId: { type: String, maxlength: 255 },
    failureReason: { type: String, trim: true, maxlength: 500 },
    providerResponse: { type: providerResponseSchema },
  },
  { ...baseSchemaOptions, collection: 'payments' },
);

// At most one successful payment per order; failed attempts remain recorded.
paymentSchema.index({ order: 1 }, { unique: true, partialFilterExpression: { status: 'PAID' } });
paymentSchema.index({ order: 1 }, { unique: true, partialFilterExpression: { checkoutActive: true } });
paymentSchema.index({ buyer: 1, createdAt: -1 });
paymentSchema.index({ seller: 1, createdAt: -1 });
paymentSchema.index({ status: 1, createdAt: -1 });
paymentSchema.index({ provider: 1, status: 1 });
paymentSchema.index({ providerTransactionId: 1 });

export const PaymentModel: Model<PaymentDocument> = model<PaymentDocument>(
  'Payment',
  paymentSchema,
);
