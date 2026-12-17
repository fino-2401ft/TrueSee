import { existsSync } from 'node:fs';
import { join } from 'node:path';
import type { ConfigContext, ExpoConfig } from 'expo/config';

const GOOGLE_SERVICES = './google-services.json';

/**
 * Everything is in app.json. This only adds the Firebase file when it is
 * there: it is not in git, and the app builds without it (but gets no pushes).
 */
export default ({ config }: ConfigContext): ExpoConfig => ({
  ...(config as ExpoConfig),
  android: {
    ...config.android,
    ...(existsSync(join(__dirname, GOOGLE_SERVICES))
      ? { googleServicesFile: GOOGLE_SERVICES }
      : {}),
  },
});
