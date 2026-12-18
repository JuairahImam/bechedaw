import { Schema } from 'mongoose';

import type { ImageMetadata } from '../types/domain.js';

/**
 * Reusable image metadata. `publicId` is intended for a future ImgBB/hosting
 * integration; this phase stores metadata only and performs no uploads.
 */
export const imageMetadataSchema = new Schema<ImageMetadata>(
  {
    url: { type: String, required: true, trim: true, maxlength: 2048 },
    publicId: { type: String, trim: true, maxlength: 255 },
    alt: { type: String, trim: true, maxlength: 200 },
    sortOrder: { type: Number, required: true, default: 0, min: 0 },
  },
  { _id: false },
);
