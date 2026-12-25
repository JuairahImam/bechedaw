import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import { env } from '../config/env.js';
import { badRequest, notFound } from '../lib/http-error.js';
import { PrivateDocumentModel } from '../models/private-document.model.js';
import { SellerApplicationModel } from '../models/seller-application.model.js';
import type { UploadFileInput } from './upload.service.js';

const key = () => createHash('sha256').update('bechedaw-private-documents-v1\0').update(env.betterAuthSecret).digest();

export async function savePrivateDocument(file: UploadFileInput, owner: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key(), iv);
  const ciphertext = Buffer.concat([cipher.update(file.buffer), cipher.final()]);
  const doc = await PrivateDocumentModel.create({
    owner, name: file.originalname.slice(0, 255), mimeType: file.mimetype.toLowerCase(),
    iv, tag: cipher.getAuthTag(), ciphertext,
  });
  return { url: `doc:${String(doc._id)}`, provider: 'private' as const, kind: 'document' as const,
    originalName: doc.name, mimeType: doc.mimeType, size: file.size };
}

export async function validatePrivateReference(reference: string | undefined, owner: string) {
  if (!reference?.startsWith('doc:')) return;
  const id = reference.slice(4);
  if (!/^[a-f0-9]{24}$/i.test(id) || !await PrivateDocumentModel.exists({ _id: id, owner })) {
    throw badRequest('Document reference does not belong to this account', 'INVALID_DOCUMENT');
  }
}

export async function readApplicationDocument(applicationId: string) {
  const application = await SellerApplicationModel.findById(applicationId).lean();
  const reference = application?.nidOrDocument;
  if (!application || !reference || !/^doc:[a-f0-9]{24}$/i.test(reference)) throw notFound('Private document not found');
  const doc = await PrivateDocumentModel.findOne({ _id: reference.slice(4), owner: application.userId }).exec();
  if (!doc) throw notFound('Private document not found');
  const decipher = createDecipheriv('aes-256-gcm', key(), doc.iv);
  decipher.setAuthTag(doc.tag);
  return { bytes: Buffer.concat([decipher.update(doc.ciphertext), decipher.final()]), name: doc.name, mimeType: doc.mimeType };
}
