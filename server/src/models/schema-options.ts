/**
 * Shared conventions applied to every domain schema:
 * automatic createdAt/updatedAt, no __v, and clean JSON output.
 * Kept structurally typed so it composes with schemas that use string ids.
 */
export const baseSchemaOptions = {
  timestamps: true,
  versionKey: false as const,
  toJSON: {
    virtuals: true,
    transform: (_document: unknown, returned: Record<string, unknown>) => {
      const clean: Record<string, unknown> = { ...returned };
      delete clean._id;
      return clean;
    },
  },
};
