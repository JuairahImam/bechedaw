import { createHash } from 'node:crypto';

import { env } from '../config/env.js';
import { savePrivateDocument } from './private-document.service.js';
import { ApiError, badRequest } from '../lib/http-error.js';

export type UploadKind = 'image' | 'document';
export type UploadProviderName = 'cloudinary' | 'imgbb' | 'private';

export interface UploadFileInput {
  originalname: string;
  mimetype: string;
  size: number;
  buffer: Buffer;
}

export interface UploadResult {
  url: string;
  publicId?: string;
  provider: UploadProviderName;
  kind: UploadKind;
  originalName: string;
  mimeType: string;
  size: number;
}

const IMAGE_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);
const DOCUMENT_MIME_TYPES = new Set([...IMAGE_MIME_TYPES, 'application/pdf']);
const IMAGE_MAX_BYTES = 5 * 1024 * 1024;
const DOCUMENT_MAX_BYTES = 3 * 1024 * 1024;

const isCloudinaryConfigured = (): boolean =>
  Boolean(env.cloudinaryCloudName && env.cloudinaryApiKey && env.cloudinaryApiSecret);

const notConfigured = (): ApiError =>
  new ApiError(
    503,
    'UPLOAD_NOT_CONFIGURED',
    'No upload provider is configured on the server (Cloudinary or ImgBB)',
  );

const resolveProvider = (): UploadProviderName => {
  if (env.uploadProvider === 'cloudinary') {
    if (!isCloudinaryConfigured()) throw notConfigured();
    return 'cloudinary';
  }
  if (env.uploadProvider === 'imgbb') {
    if (!env.imgbbApiKey) throw notConfigured();
    return 'imgbb';
  }
  if (isCloudinaryConfigured()) return 'cloudinary';
  if (env.imgbbApiKey) return 'imgbb';
  throw notConfigured();
};

const uploadToCloudinary = async (
  file: UploadFileInput,
  kind: UploadKind,
): Promise<{ url: string; publicId?: string }> => {
  const timestamp = Math.floor(Date.now() / 1000);
  const folder = `bechedaw/${kind === 'image' ? 'images' : 'documents'}`;
  const signedParams: Record<string, string | number> = { folder, timestamp };
  const toSign = Object.keys(signedParams)
    .sort()
    .map((key) => `${key}=${signedParams[key]}`)
    .join('&');
  const signature = createHash('sha1')
    .update(`${toSign}${env.cloudinaryApiSecret}`)
    .digest('hex');

  const form = new FormData();
  form.append(
    'file',
    new Blob([new Uint8Array(file.buffer)], { type: file.mimetype }),
    file.originalname,
  );
  form.append('api_key', env.cloudinaryApiKey);
  form.append('timestamp', String(timestamp));
  form.append('folder', folder);
  form.append('signature', signature);

  const resourceType = kind === 'image' ? 'image' : 'auto';
  const response = await fetch(
    `https://api.cloudinary.com/v1_1/${encodeURIComponent(env.cloudinaryCloudName)}/${resourceType}/upload`,
    { method: 'POST', body: form },
  );

  const payload = (await response.json().catch(() => ({}))) as {
    secure_url?: string;
    public_id?: string;
    error?: { message?: string };
  };

  if (!response.ok || !payload.secure_url) {
    throw new ApiError(
      502,
      'UPLOAD_FAILED',
      payload.error?.message ?? 'Cloudinary upload failed',
    );
  }

  return {
    url: payload.secure_url,
    ...(payload.public_id ? { publicId: payload.public_id } : {}),
  };
};

const uploadToImgbb = async (file: UploadFileInput): Promise<{ url: string; publicId?: string }> => {
  const baseName = file.originalname.replace(/\.[^.]+$/, '').slice(0, 100) || 'bechedaw-upload';
  const body = new URLSearchParams({
    image: file.buffer.toString('base64'),
    name: baseName,
  });

  const response = await fetch(
    `https://api.imgbb.com/1/upload?key=${encodeURIComponent(env.imgbbApiKey)}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: body.toString(),
    },
  );

  const payload = (await response.json().catch(() => ({}))) as {
    data?: { url?: string; display_url?: string; id?: string };
    error?: { message?: string };
  };
  const url = payload.data?.url ?? payload.data?.display_url;

  if (!response.ok || !url) {
    throw new ApiError(
      502,
      'UPLOAD_FAILED',
      payload.error?.message ?? 'ImgBB upload failed',
    );
  }

  return {
    url,
    ...(payload.data?.id ? { publicId: payload.data.id } : {}),
  };
};

export const uploadFile = async (
  file: UploadFileInput | undefined,
  kind: UploadKind,
  owner?: string,
): Promise<UploadResult> => {
  if (!file) {
    throw badRequest('File is required in the multipart field "file"', 'FILE_REQUIRED');
  }
  if (file.size === 0) {
    throw badRequest('Uploaded file is empty', 'EMPTY_FILE');
  }

  const mimeType = file.mimetype.toLowerCase();
  const allowedTypes = kind === 'image' ? IMAGE_MIME_TYPES : DOCUMENT_MIME_TYPES;
  if (!allowedTypes.has(mimeType)) {
    throw badRequest(
      kind === 'image'
        ? 'Unsupported image type. Allowed: JPEG, PNG, WebP, GIF'
        : 'Unsupported document type. Allowed: PDF, JPEG, PNG, WebP, GIF',
      'UNSUPPORTED_FILE_TYPE',
    );
  }

  const maxBytes = kind === 'image' ? IMAGE_MAX_BYTES : DOCUMENT_MAX_BYTES;
  if (file.size > maxBytes) {
    throw new ApiError(
      413,
      'FILE_TOO_LARGE',
      `File exceeds the ${kind === 'image' ? '5 MB image' : '3 MB document'} limit`,
    );
  }

  if (kind === 'document') {
    if (!owner) throw badRequest('Document owner required');
    return savePrivateDocument(file, owner);
  }
  const provider = resolveProvider();
  if (provider === 'imgbb' && !IMAGE_MIME_TYPES.has(mimeType)) {
    throw badRequest(
      'ImgBB only supports image uploads; configure Cloudinary to upload PDF documents',
      'UNSUPPORTED_FILE_TYPE',
    );
  }

  const uploaded =
    provider === 'cloudinary'
      ? await uploadToCloudinary(file, kind)
      : await uploadToImgbb(file);

  return {
    url: uploaded.url,
    ...(uploaded.publicId ? { publicId: uploaded.publicId } : {}),
    provider,
    kind,
    originalName: file.originalname.slice(0, 255),
    mimeType,
    size: file.size,
  };
};
