import { Schema, model } from 'mongoose';
import { baseSchemaOptions } from './schema-options.js';

const schema = new Schema({
  owner: { type: String, required: true, index: true },
  name: { type: String, required: true, maxlength: 255 },
  mimeType: { type: String, required: true },
  iv: { type: Buffer, required: true },
  tag: { type: Buffer, required: true },
  ciphertext: { type: Buffer, required: true },
}, { ...baseSchemaOptions, collection: 'privatedocuments' });

export const PrivateDocumentModel = model('PrivateDocument', schema);
