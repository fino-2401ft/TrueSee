import { existsSync } from 'node:fs';
import { join } from 'node:path';
import type { ConfigContext, ExpoConfig } from 'expo/config';
import { withReleaseSigning } from './plugins/withReleaseSigning';

const GOOGLE_SERVICES = './google-services.json';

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
