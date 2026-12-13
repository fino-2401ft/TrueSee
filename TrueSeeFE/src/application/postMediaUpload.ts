import type {
  AuthorizedFetch,
  AuthorizedOutcome,
} from '../infrastructure/authorizedFetch';
import type { UploadsApi } from '../infrastructure/uploadsApi';
import type { PostMediaType } from '../domain/post';
import { guessMimeType, isDataUri, isRemoteUrl } from '../domain/media';
import type { MediaUploader, UploadableMedia } from './mediaPorts';

/** Status used when the media host refuses a file: retrying cannot help. */
export const UPLOAD_REJECTED_STATUS = 400;

export interface PostMediaSource {
  mediaType: PostMediaType;
  /** Remote URL (already uploaded), data URI (image) or local file URI. */
  uri: string;
}

function toUploadable(source: PostMediaSource): UploadableMedia {
  if (isDataUri(source.uri)) return { kind: 'dataUri', dataUri: source.uri };
  const video = source.mediaType === 'VIDEO';
  const mimeType = guessMimeType(
    undefined,
    source.uri,
    video ? 'video/mp4' : 'image/jpeg',
  );
  const extension = mimeType.includes('quicktime')
    ? 'mov'
    : (mimeType.split('/')[1] ?? 'bin');
  return {
    kind: 'file',
    uri: source.uri,
    mimeType,
    name: `post-media.${extension}`,
  };
}

/**
 * Uploads one post attachment and returns its public URL. Network problems
 * come back as `offline` so callers can queue the post instead of failing.
 */
export function createPostMediaUpload(
  authorizedFetch: AuthorizedFetch,
  uploadsApi: UploadsApi,
  uploader: MediaUploader,
) {
  return async function uploadPostMedia(
    source: PostMediaSource,
  ): Promise<AuthorizedOutcome<string>> {
    if (isRemoteUrl(source.uri)) return { kind: 'ok', data: source.uri };

    const signature = await authorizedFetch((token) =>
      source.mediaType === 'VIDEO'
        ? uploadsApi.createPostVideoSignature(token)
        : uploadsApi.createPostMediaSignature(token),
    );
    if (signature.kind !== 'ok') return signature;

    const uploaded = await uploader.upload(
      signature.data,
      toUploadable(source),
    );
    if (uploaded.ok) return { kind: 'ok', data: uploaded.secureUrl };
    if (uploaded.reason === 'network') return { kind: 'offline' };
    return {
      kind: 'failed',
      code: 'UPLOAD_REJECTED',
      status: UPLOAD_REJECTED_STATUS,
    };
  };
}

export type UploadPostMedia = ReturnType<typeof createPostMediaUpload>;
