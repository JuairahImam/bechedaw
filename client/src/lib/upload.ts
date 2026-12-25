import { apiFetch } from './api';
import type { UploadResult } from './types';

/** Uploads a single file to the server's configured provider (Cloudinary/ImgBB). */
export async function uploadFile(file: File, kind: 'image' | 'document'): Promise<UploadResult> {
  const form = new FormData();
  form.append('file', file);
  const res = await apiFetch<{ success: true; data: { upload: UploadResult } }>(
    `/api/v1/uploads/${kind}`,
    { method: 'POST', body: form },
  );
  return res.data.upload;
}

export function isUploadNotConfigured(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    ((error as { code?: string }).code === 'UPLOAD_NOT_CONFIGURED' ||
      (error as { status?: number }).status === 503)
  );
}
