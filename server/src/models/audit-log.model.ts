import { Schema, model, type Model } from 'mongoose';

import { baseSchemaOptions } from './schema-options.js';

export interface AuditLogDocument {
  actorId: string;
  action: string;
  targetType: 'user' | 'seller_application' | 'listing';
  targetId: string;
  note?: string;
  createdAt: Date;
  updatedAt: Date;
}

const auditLogSchema = new Schema<AuditLogDocument>(
  {
    actorId: { type: String, required: true },
    action: { type: String, required: true },
    targetType: { type: String, enum: ['user', 'seller_application', 'listing'], required: true },
    targetId: { type: String, required: true },
    note: { type: String, maxlength: 500 },
  },
  { ...baseSchemaOptions, collection: 'auditlogs' },
);

auditLogSchema.index({ targetId: 1, createdAt: -1 });
auditLogSchema.index({ actorId: 1, createdAt: -1 });

export const AuditLogModel: Model<AuditLogDocument> = model<AuditLogDocument>(
  'AuditLog',
  auditLogSchema,
);
