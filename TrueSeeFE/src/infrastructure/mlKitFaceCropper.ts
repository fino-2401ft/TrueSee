import FaceDetection from '@react-native-ml-kit/face-detection';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import type { FaceCropper, TempFiles } from '../application/deepfakeDetection';
import {
  DEEPFAKE_INPUT_SIZE,
  faceCropBox,
  largestFace,
} from '../domain/deepfake';
import { base64ToBytes, jpegToRgbFloat } from './imagePixels';

/**
 * The crop is saved at twice the model's size and averaged down after
 * decoding: Android JPEGs store colour at half resolution, and jpeg-js only
 * repeats those pixels, which measurably shifts the model's score.
 */
const OVERSAMPLE = 2;
const SAVED_SIZE = DEEPFAKE_INPUT_SIZE * OVERSAMPLE;

/**
 * Finds the largest face with ML Kit (on device), cuts a square around it
 * and returns its RGB pixels at the model's input size.
 */
export function createMlKitFaceCropper(tempFiles: TempFiles): FaceCropper {
  return {
    async cropLargestFace(frame) {
      const faces = await FaceDetection.detect(frame.uri, {
        performanceMode: 'accurate',
        minFaceSize: 0.1,
      });
      const face = largestFace(faces);
      if (!face) return null;

      const box = faceCropBox(face.frame, frame.width, frame.height);
      const context = ImageManipulator.manipulate(frame.uri);
      context
        .crop({
          originX: box.left,
          originY: box.top,
          width: box.width,
          height: box.height,
        })
        .resize({ width: SAVED_SIZE, height: SAVED_SIZE });
      const rendered = await context.renderAsync();
      const saved = await rendered.saveAsync({
        format: SaveFormat.JPEG,
        compress: 1,
        base64: true,
      });
      context.release();
      rendered.release();
      tempFiles.discard(saved.uri);
      if (!saved.base64) throw new Error('Face crop could not be read.');
      return jpegToRgbFloat(
        base64ToBytes(saved.base64),
        DEEPFAKE_INPUT_SIZE,
        DEEPFAKE_INPUT_SIZE,
        OVERSAMPLE,
      );
    },
  };
}
