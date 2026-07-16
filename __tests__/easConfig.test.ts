import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

type BuildProfile = {
  environment?: string;
  distribution?: string;
  env?: Record<string, string>;
  android?: {
    buildType?: string;
  };
};

const easConfig = JSON.parse(readFileSync(resolve(__dirname, '..', 'eas.json'), 'utf8')) as {
  build: Record<string, BuildProfile>;
};

describe('EAS build profiles', () => {
  it('builds closed testing as a store AAB with the subscription gate disabled', () => {
    expect(easConfig.build['closed-testing']).toMatchObject({
      environment: 'preview',
      distribution: 'store',
      env: {
        SUBSCRIPTION_GATE_ENABLED: 'false',
      },
      android: {
        buildType: 'app-bundle',
      },
    });
  });

  it('builds production as a store AAB with the subscription gate enabled', () => {
    expect(easConfig.build.production).toMatchObject({
      environment: 'production',
      distribution: 'store',
      env: {
        SUBSCRIPTION_GATE_ENABLED: 'true',
      },
      android: {
        buildType: 'app-bundle',
      },
    });
  });
});
