import { injectReleaseSigning } from '../../plugins/withReleaseSigning';

const SAMPLE_BUILD_GRADLE = `
android {
    defaultConfig {
        applicationId 'com.truesee.app'
    }
    signingConfigs {
        debug {
            storeFile file('debug.keystore')
            storePassword 'android'
            keyAlias 'androiddebugkey'
            keyPassword 'android'
        }
    }
    buildTypes {
        debug {
            signingConfig signingConfigs.debug
        }
        release {
            signingConfig signingConfigs.debug
            minifyEnabled enableMinifyInReleaseBuilds
        }
    }
}
`;

describe('injectReleaseSigning', () => {
  it('adds a release signingConfig driven by MYAPP_UPLOAD_* Gradle properties', () => {
    const result = injectReleaseSigning(SAMPLE_BUILD_GRADLE);

    expect(result).toContain('release {');
    expect(result).toContain(
      "if (project.hasProperty('MYAPP_UPLOAD_STORE_FILE'))",
    );
    expect(result).toContain('storeFile file(MYAPP_UPLOAD_STORE_FILE)');
    expect(result).toContain('storePassword MYAPP_UPLOAD_STORE_PASSWORD');
    expect(result).toContain('keyAlias MYAPP_UPLOAD_KEY_ALIAS');
    expect(result).toContain('keyPassword MYAPP_UPLOAD_KEY_PASSWORD');
  });

  it('switches buildTypes.release.signingConfig while keeping debug unchanged', () => {
    const result = injectReleaseSigning(SAMPLE_BUILD_GRADLE);

    expect(result).toContain(
      "signingConfig project.hasProperty('MYAPP_UPLOAD_STORE_FILE') ? signingConfigs.release : signingConfigs.debug",
    );
    expect(result).toMatch(/debug\s*\{\s*signingConfig signingConfigs\.debug/);
  });

  it('is idempotent when applied twice', () => {
    const once = injectReleaseSigning(SAMPLE_BUILD_GRADLE);
    const twice = injectReleaseSigning(once);

    expect(twice).toBe(once);
  });

  it('throws when signingConfigs or release signingConfig markers are missing', () => {
    expect(() => injectReleaseSigning('android { }')).toThrow(/signingConfigs/);
    expect(() =>
      injectReleaseSigning(`
android {
    signingConfigs {
        debug {
            storeFile file('debug.keystore')
        }
    }
    buildTypes {
        release {
        }
    }
}
`),
    ).toThrow(/buildTypes\.release/);
  });
});
