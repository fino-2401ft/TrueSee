import * as ImagePicker from 'expo-image-picker';
import {
  inferImageMime,
  messageForProfileError,
  validateAvatarAsset,
} from '../domain/profile';
import type { AuthorizedFetch } from '../infrastructure/authorizedFetch';
import { uploadImageToCloudinary } from '../infrastructure/cloudinaryUpload';
import type { UploadsApi } from '../infrastructure/uploadsApi';
import type { AuthStore } from './authStore';
import type { UpdateProfileOutcome } from './updateProfile';

export type PickAvatarOutcome =
  | { kind: 'cancelled' }
  | { kind: 'uploaded'; secureUrl: string }
  | { kind: 'error'; message: string }
  | { kind: 'sessionExpired'; message: string };

export function createPickAndUploadAvatar(
  authorizedFetch: AuthorizedFetch,
  uploadsApi: UploadsApi,
  authStore?: AuthStore,
) {
  return async function pickAndUploadAvatar(): Promise<PickAvatarOutcome> {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      return {
        kind: 'error',
        message: 'Photo library permission is required to set an avatar.',
      };
    }

    const picked = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.85,
      // Base64 avoids Android content:// FormData failures with OkHttp.
      base64: true,
    });
    if (picked.canceled || !picked.assets[0]) {
      return { kind: 'cancelled' };
    }

    const asset = picked.assets[0];
    const mime = inferImageMime(
      asset.mimeType ?? undefined,
      asset.uri,
      asset.fileName ?? undefined,
    );
    if (!validateAvatarAsset(mime, asset.fileSize)) {
      return {
        kind: 'error',
        message: 'Choose a JPEG or PNG under 5 MB.',
      };
    }
    if (!asset.base64) {
      return {
        kind: 'error',
        message: 'Could not read that photo. Try another image.',
      };
    }

    const sigOutcome = await authorizedFetch((token) =>
      uploadsApi.createAvatarSignature(token),
    );
    if (sigOutcome.kind === 'offline') {
      return { kind: 'error', message: messageForProfileError('NETWORK') };
    }
    if (sigOutcome.kind === 'rejected') {
      authStore?.getState().setSignedOut();
      return {
        kind: 'sessionExpired',
        message: messageForProfileError('UNAUTHENTICATED'),
      };
    }
    if (sigOutcome.kind === 'failed') {
      return {
        kind: 'error',
        message: messageForProfileError(sigOutcome.code ?? 'UNKNOWN'),
      };
    }

    const uploaded = await uploadImageToCloudinary(
      sigOutcome.data,
      `data:${mime};base64,${asset.base64}`,
    );
    if (!uploaded.ok) {
      return {
        kind: 'error',
        message:
          uploaded.reason === 'network'
            ? 'Could not upload the photo (Cloudinary unreachable). Check internet and try again.'
            : (uploaded.message ?? 'Avatar upload failed. Try another photo.'),
      };
    }
    return { kind: 'uploaded', secureUrl: uploaded.secureUrl };
  };
}

export type PersistAvatarFn = (
  avatarUrl: string | null,
) => Promise<UpdateProfileOutcome>;
