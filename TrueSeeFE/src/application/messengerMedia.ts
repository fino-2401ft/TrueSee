import * as ImagePicker from 'expo-image-picker';
import type { createAuthorizedFetch } from '../infrastructure/authorizedFetch';
import type { UploadsApi } from '../infrastructure/uploadsApi';
import { uploadImageToCloudinary } from '../infrastructure/cloudinaryUpload';
import type { MessageMedia, SendMessageInput } from '../domain/message';

type AuthFetch = ReturnType<typeof createAuthorizedFetch>;

function uuid(): string {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

function mimeFromAsset(
  asset: ImagePicker.ImagePickerAsset,
  fallback: string,
): string {
  if (asset.mimeType) return asset.mimeType;
  const uri = asset.uri.toLowerCase();
  if (uri.endsWith('.png')) return 'image/png';
  if (uri.endsWith('.webp')) return 'image/webp';
  if (uri.endsWith('.gif')) return 'image/gif';
  if (uri.endsWith('.mp4')) return 'video/mp4';
  if (uri.endsWith('.mov')) return 'video/quicktime';
  return fallback;
}

export function createMessengerMediaUseCases(
  authorizedFetch: AuthFetch,
  uploadsApi: UploadsApi,
) {
  return {
    async pickAndBuildImageInput(): Promise<
      | { kind: 'ok'; input: SendMessageInput }
      | { kind: 'cancelled' }
      | { kind: 'error'; message: string }
    > {
      const permission =
        await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        return { kind: 'error', message: 'Photo library permission denied.' };
      }

      // Must use base64 data-URI — Android content:// URIs fail Cloudinary FormData uploads
      // (same pattern as post/avatar uploads).
      const picked = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: false,
        quality: 0.85,
        base64: true,
      });
      if (picked.canceled || !picked.assets[0]) return { kind: 'cancelled' };
      const asset = picked.assets[0];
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
      if (sig.kind !== 'ok') {
        return {
          kind: 'error',
          message:
            sig.kind === 'failed'
              ? sig.code === 'UPLOAD_CONFIG_MISSING'
                ? 'Image upload is not configured on the server.'
                : (sig.code ?? 'Could not prepare upload.')
              : 'Could not prepare upload.',
        };
      }

      const mime = mimeFromAsset(asset, 'image/jpeg');
      const uploaded = await uploadImageToCloudinary(
        sig.data,
        `data:${mime};base64,${asset.base64}`,
      );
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
        input: {
          clientMessageId: uuid(),
          kind: 'IMAGE',
          media: [media],
        },
      };
    },

    async pickAndBuildVideoInput(): Promise<
      | { kind: 'ok'; input: SendMessageInput }
      | { kind: 'cancelled' }
      | { kind: 'error'; message: string }
      | { kind: 'too_long' }
    > {
      const permission =
        await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        return { kind: 'error', message: 'Photo library permission denied.' };
      }

      const picked = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['videos'],
        quality: 0.8,
        // Avoid base64 for video (too large); use RN file FormData shape below.
      });
      if (picked.canceled || !picked.assets[0]) return { kind: 'cancelled' };
      const asset = picked.assets[0];
      const durationSec =
        asset.duration != null
          ? asset.duration > 1000
            ? asset.duration / 1000
            : asset.duration
          : null;
      if (durationSec == null || durationSec > 30) {
        return { kind: 'too_long' };
      }

      const sig = await authorizedFetch((token) =>
        uploadsApi.createChatMediaSignature(token, 'chat_video'),
      );
      if (sig.kind === 'offline') {
        return { kind: 'error', message: 'Offline — reconnect to send video.' };
      }
      if (sig.kind !== 'ok') {
        return {
          kind: 'error',
          message:
            sig.kind === 'failed'
              ? sig.code === 'UPLOAD_CONFIG_MISSING'
                ? 'Video upload is not configured on the server.'
                : (sig.code ?? 'Could not prepare upload.')
              : 'Could not prepare upload.',
        };
      }

      const mime = mimeFromAsset(asset, 'video/mp4');
      const uploaded = await uploadImageToCloudinary(sig.data, {
        uri: asset.uri,
        type: mime,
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
        input: {
          clientMessageId: uuid(),
          kind: 'VIDEO',
          media: [media],
        },
      };
    },
  };
}
