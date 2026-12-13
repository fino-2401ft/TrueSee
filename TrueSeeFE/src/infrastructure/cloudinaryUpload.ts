import type { UploadSignature } from './uploadsApi';
import type { MediaUploader } from '../application/mediaPorts';

export type CloudinaryUploadResult =
  | { ok: true; secureUrl: string }
  | { ok: false; reason: 'network' | 'rejected'; message?: string };

/** React Native FormData file descriptor (not a web Blob). */
export type LocalUploadFile = {
  uri: string;
  type: string;
  name: string;
};

const UPLOAD_TIMEOUT_MS = 60_000;

/**
 * Upload a data-URI / remote URL string, or an RN local file, to Cloudinary.
 * Prefer `data:<mime>;base64,...` for images on Android — `content://` string
 * URIs in FormData often fail.
 */
export async function uploadImageToCloudinary(
  signature: UploadSignature,
  fileValue: string | LocalUploadFile,
): Promise<CloudinaryUploadResult> {
  const form = new FormData();
  if (typeof fileValue === 'string') {
    form.append('file', fileValue);
  } else {
    // RN accepts { uri, type, name } as FormData file parts.
    form.append('file', fileValue as unknown as Blob);
  }
  form.append('api_key', signature.apiKey);
  form.append('timestamp', String(signature.timestamp));
  form.append('signature', signature.signature);
  form.append('public_id', signature.publicId);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), UPLOAD_TIMEOUT_MS);
  try {
    const response = await fetch(signature.uploadUrl, {
      method: 'POST',
      body: form,
      signal: controller.signal,
    });
    const json = (await response.json().catch(() => null)) as {
      secure_url?: string;
      error?: { message?: string };
    } | null;
    if (!response.ok || !json?.secure_url) {
      return {
        ok: false,
        reason: 'rejected',
        message: json?.error?.message ?? 'Cloudinary upload was rejected.',
      };
    }
    return { ok: true, secureUrl: json.secure_url };
  } catch {
    return { ok: false, reason: 'network' };
  } finally {
    clearTimeout(timer);
  }
}

export function createCloudinaryUploader(): MediaUploader {
  return {
    upload(signature, media) {
      return uploadImageToCloudinary(
        signature,
        media.kind === 'dataUri'
          ? media.dataUri
          : { uri: media.uri, type: media.mimeType, name: media.name },
      );
    },
  };
}
