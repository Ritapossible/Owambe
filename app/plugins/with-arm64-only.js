const { withAppBuildGradle, withGradleProperties } = require('expo/config-plugins')

/**
 * Builds the APK for 64-bit ARM phones only (arm64-v8a: the Seeker and nearly every Android phone
 * since 2019). Dropping 32-bit ARM and the two emulator ABIs cuts the APK to roughly a third.
 * Remove this plugin from app.json to build for every ABI again.
 */
const ABI = 'arm64-v8a'

module.exports = function withArm64Only(config) {
  // React Native and native modules built from source compile for this ABI only.
  config = withGradleProperties(config, (c) => {
    c.modResults = c.modResults.filter((p) => !(p.type === 'property' && p.key === 'reactNativeArchitectures'))
    c.modResults.push({ type: 'property', key: 'reactNativeArchitectures', value: ABI })
    return c
  })
  // Prebuilt native libraries inside dependencies are packaged for this ABI only.
  return withAppBuildGradle(config, (c) => {
    if (!c.modResults.contents.includes(`abiFilters "${ABI}"`)) {
      c.modResults.contents = c.modResults.contents.replace(
        /defaultConfig\s*\{/,
        (m) => `${m}\n        ndk { abiFilters "${ABI}" }`,
      )
    }
    return c
  })
}
