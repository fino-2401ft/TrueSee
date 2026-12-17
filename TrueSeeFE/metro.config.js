// Expo's default Metro config, plus .onnx so the on-device deepfake model
// (assets/models/truesee_b0.onnx) is bundled as an asset.
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);
config.resolver.assetExts.push('onnx');

module.exports = config;
