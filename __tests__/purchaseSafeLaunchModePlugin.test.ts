const { setMainActivityLaunchMode } = require('../plugins/withPurchaseSafeLaunchMode');

describe('withPurchaseSafeLaunchMode', () => {
  it('sets the main Android activity to singleTop', () => {
    const manifest = {
      manifest: {
        application: [
          {
            activity: [
              {
                $: {
                  'android:name': '.MainActivity',
                  'android:launchMode': 'singleTask',
                },
                'intent-filter': [
                  {
                    action: [{ $: { 'android:name': 'android.intent.action.MAIN' } }],
                    category: [{ $: { 'android:name': 'android.intent.category.LAUNCHER' } }],
                  },
                ],
              },
            ],
          },
        ],
      },
    };

    setMainActivityLaunchMode(manifest);

    expect(manifest.manifest.application[0].activity[0].$['android:launchMode']).toBe('singleTop');
  });
});
