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

/** Long enough for a 30-second video on a slow connection. */
const UPLOAD_TIMEOUT_MS = 180_000;

interface CloudinaryResponse {
  secure_url?: string;
  error?: { message?: string };
}

function parseResponse(text: string): CloudinaryResponse | null {
  try {
    return JSON.parse(text) as CloudinaryResponse;
  } catch {
    return null;
  }
}

/**
 * Expo replaces the global `fetch` with one that cannot send local files
 * (`{ uri, type, name }` parts), so uploads use React Native's XMLHttpRequest.
 */
function postForm(
  url: string,
  form: FormData,
): Promise<{ status: number; body: CloudinaryResponse | null } | null> {
  return new Promise((resolve) => {
    const request = new XMLHttpRequest();
    request.open('POST', url);
    request.timeout = UPLOAD_TIMEOUT_MS;
    request.onload = () =>
      resolve({
        status: request.status,
        body: parseResponse(request.responseText),
      });
    request.onerror = () => resolve(null);
    request.ontimeout = () => resolve(null);
    request.send(form);
  });
}

/**
 * Upload a data-URI / remote URL string, an RN local file, or (in the browser)
 * a Blob to Cloudinary.
 * Prefer `data:<mime>;base64,...` for images on Android — `content://` string
 * URIs in FormData often fail.
 */
export async function uploadImageToCloudinary(
  signature: UploadSignature,
  fileValue: string | LocalUploadFile | Blob,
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

  const response = await postForm(signature.uploadUrl, form);
  if (!response) return { ok: false, reason: 'network' };
  const { status, body } = response;
  if (status < 200 || status >= 300 || !body?.secure_url) {
    return {
      ok: false,
      reason: 'rejected',
      message: body?.error?.message ?? 'Cloudinary upload was rejected.',
    };
  }
  return { ok: true, secureUrl: body.secure_url };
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
