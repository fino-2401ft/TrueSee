import FaceDetection from '@react-native-ml-kit/face-detection';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import type { FaceCropper } from '../application/deepfakeDetection';
import {
  DEEPFAKE_INPUT_SIZE,
  largestFace,
  padFaceBox,
} from '../domain/deepfake';
import { base64ToBytes, jpegToRgbFloat } from './imagePixels';

/**
 * Finds the largest face with ML Kit (on device), crops it with 20% padding,
 * resizes it to 224x224 and returns its RGB pixels for the model.
 */
export function createMlKitFaceCropper(): FaceCropper {
  return {
    async cropLargestFace(frame) {
      const faces = await FaceDetection.detect(frame.uri, {
        performanceMode: 'accurate',
        minFaceSize: 0.1,
      });
      const face = largestFace(faces);
      if (!face) return null;

      const box = padFaceBox(face.frame, frame.width, frame.height);
      const context = ImageManipulator.manipulate(frame.uri);
      context
        .crop({
          originX: box.left,
          originY: box.top,
          width: box.width,
          height: box.height,
        })
        .resize({ width: DEEPFAKE_INPUT_SIZE, height: DEEPFAKE_INPUT_SIZE });
      const rendered = await context.renderAsync();
      const saved = await rendered.saveAsync({
        format: SaveFormat.JPEG,
        compress: 1,
        base64: true,
      });
      context.release();
      rendered.release();
      if (!saved.base64) throw new Error('Face crop could not be read.');
      return jpegToRgbFloat(
        base64ToBytes(saved.base64),
        DEEPFAKE_INPUT_SIZE,
        DEEPFAKE_INPUT_SIZE,
      );
    },
  };
}
