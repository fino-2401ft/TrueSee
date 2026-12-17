import type { AuthorizedFetch } from '../infrastructure/authorizedFetch';
import type { UploadsApi } from '../infrastructure/uploadsApi';
import type { MessageMedia, SendMessageInput } from '../domain/message';
import { guessMimeType } from '../domain/media';
import type { MediaPicker, MediaUploader } from './mediaPorts';

function uuid(): string {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

type BuildOutcome =
  | { kind: 'ok'; input: SendMessageInput }
  | { kind: 'cancelled' }
  | { kind: 'error'; message: string };

function signatureError(
  sig: { kind: 'rejected' } | { kind: 'failed'; code?: string },
  what: 'Image' | 'Video',
): BuildOutcome {
  return {
    kind: 'error',
    message:
      sig.kind === 'failed'
        ? sig.code === 'UPLOAD_CONFIG_MISSING'
          ? `${what} upload is not configured on the server.`
          : (sig.code ?? 'Could not prepare upload.')
        : 'Could not prepare upload.',
  };
}

export function createMessengerMediaUseCases(
  authorizedFetch: AuthorizedFetch,
  uploadsApi: UploadsApi,
  picker: MediaPicker,
  uploader: MediaUploader,
) {
  return {
    async pickAndBuildImageInput(): Promise<BuildOutcome> {
      const picked = await picker.pickImage({ quality: 0.85 });
      if (picked.kind === 'denied') {
        return { kind: 'error', message: 'Photo library permission denied.' };
      }
      if (picked.kind === 'cancelled') return { kind: 'cancelled' };
      const asset = picked.media;
      if (!asset.base64) {
        return {
          kind: 'error',
          message: 'Could not read that photo. Try another image.',
        };
      }

      const sig = await authorizedFetch((token) =>
        uploadsApi.createChatMediaSignature(token, 'chat_image'),
      );
      if (sig.kind === 'offline') {
        return {
          kind: 'error',
          message: 'Offline — reconnect to send photos.',
        };
      }
      if (sig.kind !== 'ok') return signatureError(sig, 'Image');

      const mime = guessMimeType(asset.mimeType, asset.uri, 'image/jpeg');
      const uploaded = await uploader.upload(sig.data, {
        kind: 'dataUri',
        dataUri: `data:${mime};base64,${asset.base64}`,
      });
      if (!uploaded.ok) {
        return {
          kind: 'error',
          message:
            uploaded.reason === 'network'
              ? 'Could not reach Cloudinary. Check internet and try again.'
              : (uploaded.message ?? 'Upload failed. Try another photo.'),
        };
      }

      const media: MessageMedia = {
        cloudinaryPublicId: sig.data.publicId,
        secureUrl: uploaded.secureUrl,
        resourceType: 'image',
        width: asset.width,
        height: asset.height,
      };
      return {
        kind: 'ok',
        input: { clientMessageId: uuid(), kind: 'IMAGE', media: [media] },
      };
    },

    async pickAndBuildVideoInput(): Promise<
      BuildOutcome | { kind: 'too_long' }
    > {
      const picked = await picker.pickVideo({ quality: 0.8 });
      if (picked.kind === 'denied') {
        return { kind: 'error', message: 'Photo library permission denied.' };
      }
      if (picked.kind === 'cancelled') return { kind: 'cancelled' };
      const asset = picked.media;
      const durationSec = asset.durationSeconds ?? null;
      if (durationSec == null || durationSec > 30) {
        return { kind: 'too_long' };
      }

      const sig = await authorizedFetch((token) =>
        uploadsApi.createChatMediaSignature(token, 'chat_video'),
      );
      if (sig.kind === 'offline') {
        return { kind: 'error', message: 'Offline — reconnect to send video.' };
      }
      if (sig.kind !== 'ok') return signatureError(sig, 'Video');

      const mime = guessMimeType(asset.mimeType, asset.uri, 'video/mp4');
      const uploaded = await uploader.upload(sig.data, {
        kind: 'file',
        uri: asset.uri,
        mimeType: mime,
        name: `chat-video.${mime.includes('quicktime') ? 'mov' : 'mp4'}`,
      });
      if (!uploaded.ok) {
        return {
          kind: 'error',
          message:
            uploaded.reason === 'network'
              ? 'Could not reach Cloudinary. Check internet and try again.'
              : (uploaded.message ?? 'Upload failed. Try another video.'),
        };
      }

      const media: MessageMedia = {
        cloudinaryPublicId: sig.data.publicId,
        secureUrl: uploaded.secureUrl,
        resourceType: 'video',
        durationSeconds: durationSec,
        width: asset.width,
        height: asset.height,
      };
      return {
        kind: 'ok',
        input: { clientMessageId: uuid(), kind: 'VIDEO', media: [media] },
      };
    },
  };
}
