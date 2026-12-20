import { existsSync } from 'node:fs';
import { join } from 'node:path';
import type { ConfigContext, ExpoConfig } from 'expo/config';
import { withAppBuildGradle } from 'expo/config-plugins';

const GOOGLE_SERVICES = './google-services.json';

const RELEASE_SIGNING_CONFIG_BLOCK = `        release {
            if (project.hasProperty('MYAPP_UPLOAD_STORE_FILE')) {
                storeFile file(MYAPP_UPLOAD_STORE_FILE)
                storePassword MYAPP_UPLOAD_STORE_PASSWORD
                keyAlias MYAPP_UPLOAD_KEY_ALIAS
                keyPassword MYAPP_UPLOAD_KEY_PASSWORD
            }
        }`;

const RELEASE_SIGNING_ASSIGNMENT =
  "signingConfig project.hasProperty('MYAPP_UPLOAD_STORE_FILE') ? signingConfigs.release : signingConfigs.debug";

/**
 * Injects an opt-in Android release signing config driven by MYAPP_UPLOAD_*
 * Gradle properties (passed by Fastlane / CI). Local dev builds keep using
 * debug.keystore when those properties are omitted.
 */
export function injectReleaseSigning(buildGradle: string): string {
  if (buildGradle.includes('MYAPP_UPLOAD_STORE_FILE')) {
    return buildGradle;
  }

  const signingConfigsPattern =
    /(signingConfigs\s*\{\s*debug\s*\{[\s\S]*?\n\s*\})(\n\s*\})/;
  if (!signingConfigsPattern.test(buildGradle)) {
    throw new Error(
      'withReleaseSigning: could not locate signingConfigs.debug block in android/app/build.gradle',
    );
  }

  let updated = buildGradle.replace(
    signingConfigsPattern,
    `$1\n${RELEASE_SIGNING_CONFIG_BLOCK}$2`,
  );

  const releaseBuildTypePattern =
    /(buildTypes\s*\{[\s\S]*?\brelease\s*\{[\s\S]*?)signingConfig\s+signingConfigs\.debug/;
  if (!releaseBuildTypePattern.test(updated)) {
    throw new Error(
      'withReleaseSigning: could not locate buildTypes.release signingConfig in android/app/build.gradle',
    );
  }

  updated = updated.replace(
    releaseBuildTypePattern,
    `$1${RELEASE_SIGNING_ASSIGNMENT}`,
  );

  return updated;
}

export function withReleaseSigning(config: ExpoConfig): ExpoConfig {
  return withAppBuildGradle(config, (mod) => {
    mod.modResults.contents = injectReleaseSigning(mod.modResults.contents);
    return mod;
  });
}

/**
 * Everything is in app.json. This adds the Firebase file when it is present
 * (git-ignored; the app builds without it, without pushes) and wires opt-in
 * Android release signing via MYAPP_UPLOAD_* Gradle properties.
 */
export default ({ config }: ConfigContext): ExpoConfig => {
  const baseConfig: ExpoConfig = {
    ...(config as ExpoConfig),
    android: {
      ...config.android,
      ...(existsSync(join(__dirname, GOOGLE_SERVICES))
        ? { googleServicesFile: GOOGLE_SERVICES }
        : {}),
    },
  };
  return withReleaseSigning(baseConfig);
};
