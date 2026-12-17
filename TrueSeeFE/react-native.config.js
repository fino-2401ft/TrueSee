// onnxruntime-react-native ships a legacy unimodule.json, so Expo autolinking
// treats it as an (empty) Expo module and React Native autolinking skips it:
// its native package was never registered ("install of null" at startup).
// Declaring it here makes React Native autolinking register the package.
module.exports = {
  dependencies: {
    'onnxruntime-react-native': {
      platforms: {
        android: {
          packageImportPath:
            'import ai.onnxruntime.reactnative.OnnxruntimePackage;',
          packageInstance: 'new OnnxruntimePackage()',
        },
      },
    },
  },
};
