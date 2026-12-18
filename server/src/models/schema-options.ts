import type { SchemaOptions } from 'mongoose';

/**
 * Shared conventions applied to every future domain schema:
 * automatic createdAt/updatedAt, no __v, and clean JSON output.
 */
export const baseSchemaOptions: SchemaOptions = {
  timestamps: true,
  versionKey: false,
  toJSON: {
    virtuals: true,
    transform: (_document, returned) => {
      const clean: Record<string, unknown> = { ...(returned as Record<string, unknown>) };
      delete clean._id;
      return clean;
    },
  },
};
