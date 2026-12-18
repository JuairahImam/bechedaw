import { Schema, model, type Model, type Types } from 'mongoose';

import { baseSchemaOptions } from './schema-options.js';

export interface CategoryDocument {
  name: string;
  slug: string;
  description?: string;
  image?: string;
  parentCategory?: Types.ObjectId | null;
  isActive: boolean;
  sortOrder: number;
  createdAt: Date;
  updatedAt: Date;
}

const categorySchema = new Schema<CategoryDocument>(
  {
    name: { type: String, required: true, trim: true, minlength: 2, maxlength: 100 },
    slug: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      match: /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
    },
    description: { type: String, trim: true, maxlength: 500 },
    image: { type: String, trim: true, maxlength: 2048 },
    parentCategory: { type: Schema.Types.ObjectId, ref: 'Category', default: null },
    isActive: { type: Boolean, default: true },
    sortOrder: { type: Number, default: 0, min: 0 },
  },
  { ...baseSchemaOptions, collection: 'categories' },
);

categorySchema.index({ slug: 1 }, { unique: true });
categorySchema.index({ name: 1 }, { unique: true });
categorySchema.index({ parentCategory: 1, sortOrder: 1 });
categorySchema.index({ isActive: 1, sortOrder: 1 });

categorySchema.pre('validate', async function () {
  if (this.parentCategory) {
    if (this._id && this.parentCategory.equals(this._id)) {
      throw new Error('A category cannot be its own parent');
    }

    const parent = await (this.constructor as Model<CategoryDocument>).exists({
      _id: this.parentCategory,
    });
    if (!parent) {
      throw new Error('Parent category does not exist');
    }
  }
});

export const CategoryModel: Model<CategoryDocument> = model<CategoryDocument>(
  'Category',
  categorySchema,
);
