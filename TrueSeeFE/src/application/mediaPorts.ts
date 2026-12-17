import type { UploadSignature } from '../infrastructure/uploadsApi';

/** A file the user picked from the library. */
export interface PickedMedia {
  uri: string;
  mimeType?: string;
  fileName?: string;
  fileSize?: number;
  width?: number;
  height?: number;
  /** Present for images when requested; used to upload as a data URI. */
  base64?: string;
  /** Present for videos, already in seconds. */
  durationSeconds?: number | null;
}

export type MediaPickResult =
  | { kind: 'picked'; media: PickedMedia }
  | { kind: 'cancelled' }
  | { kind: 'denied' };

export interface MediaPicker {
  pickImage(options: {
    quality: number;
    square?: boolean;
  }): Promise<MediaPickResult>;
  pickVideo(options: {
    quality?: number;
    maxDurationSeconds?: number;
  }): Promise<MediaPickResult>;
}

/** A data URI (images) or a local file (videos) to send to the media host. */
export type UploadableMedia =
  | { kind: 'dataUri'; dataUri: string }
  | { kind: 'file'; uri: string; mimeType: string; name: string };

export type MediaUploadResult =
  | { ok: true; secureUrl: string }
  | { ok: false; reason: 'network' | 'rejected'; message?: string };

export interface MediaUploader {
  upload(
    signature: UploadSignature,
    media: UploadableMedia,
  ): Promise<MediaUploadResult>;
}
