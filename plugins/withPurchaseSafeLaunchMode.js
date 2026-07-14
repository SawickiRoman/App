const { AndroidConfig, withAndroidManifest } = require('@expo/config-plugins');

function setMainActivityLaunchMode(androidManifest) {
  const mainActivity = AndroidConfig.Manifest.getMainActivityOrThrow(androidManifest);
  mainActivity.$['android:launchMode'] = 'singleTop';
  return androidManifest;
}

function withPurchaseSafeLaunchMode(config) {
  return withAndroidManifest(config, (configWithManifest) => {
    setMainActivityLaunchMode(configWithManifest.modResults);
    return configWithManifest;
  });
}

module.exports = withPurchaseSafeLaunchMode;
module.exports.setMainActivityLaunchMode = setMainActivityLaunchMode;
