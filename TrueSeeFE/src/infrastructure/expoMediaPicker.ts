import * as ImagePicker from 'expo-image-picker';
import type {
  MediaPicker,
  MediaPickResult,
  PickedMedia,
} from '../application/mediaPorts';
import { normalizeDurationSeconds } from '../domain/media';

function toPicked(asset: ImagePicker.ImagePickerAsset): PickedMedia {
  return {
    uri: asset.uri,
    mimeType: asset.mimeType ?? undefined,
    fileName: asset.fileName ?? undefined,
    fileSize: asset.fileSize ?? undefined,
    width: asset.width,
    height: asset.height,
    base64: asset.base64 ?? undefined,
    durationSeconds:
      asset.type === 'video' ? normalizeDurationSeconds(asset.duration) : null,
  };
}

async function launch(
  options: ImagePicker.ImagePickerOptions,
): Promise<MediaPickResult> {
  const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!permission.granted) return { kind: 'denied' };
  const picked = await ImagePicker.launchImageLibraryAsync(options);
  const asset = picked.canceled ? undefined : picked.assets[0];
  if (!asset) return { kind: 'cancelled' };
  return { kind: 'picked', media: toPicked(asset) };
}

export function createExpoMediaPicker(): MediaPicker {
  return {
    pickImage({ quality, square }) {
      return launch({
        mediaTypes: ['images'],
        allowsEditing: Boolean(square),
        ...(square ? { aspect: [1, 1] as [number, number] } : {}),
        quality,
        // Base64 avoids Android content:// FormData failures with OkHttp.
        base64: true,
      });
    },
    pickVideo({ quality, maxDurationSeconds }) {
      return launch({
        mediaTypes: ['videos'],
        allowsEditing: false,
        ...(quality != null ? { quality } : {}),
        ...(maxDurationSeconds != null
          ? { videoMaxDuration: maxDurationSeconds }
          : {}),
      });
    },
  };
}
