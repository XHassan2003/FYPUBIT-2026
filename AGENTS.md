# Expo HAS CHANGED

Read the exact versioned docs at https://docs.expo.dev/versions/v58.0.0/ before writing any code.

This project moved 54 → 55 → 56 → 57 in one go, then to 58. Anything you
remember about SDK 54 is four releases stale, and several were breaking:

- **SDK 55** removed `newArchEnabled` and `edgeToEdgeEnabled` from app.json.
  The legacy architecture is gone and edge-to-edge is mandatory, so neither is
  a choice any more.
- **SDK 56** detached `expo-router` from react-navigation. Do not import from
  `@react-navigation/*` — those packages are uninstalled, and their types no
  longer match what expo-router passes. `app/(tabs)/_layout.tsx` reads its tab
  bar props off `Tabs` itself; copy that approach rather than reaching into
  `expo-router/build`.
- **RN 0.85** removed `StyleSheet.absoluteFillObject`. `absoluteFill` is a
  registered style, not a plain object, so it cannot be spread — write the four
  properties out.
- **SDK 56** also enabled the React Compiler lint rules. See `eslint.config.js`
  for which are off and why: `react-hooks/immutability` is wrong for Reanimated
  shared values, and `set-state-in-effect` is a warning with real work behind it.
- **SDK 58** (React Native 0.88) changed what a custom tab bar receives:
  `navigation` is gone. Use `emitter.emit` for `tabPress` and
  `navigateToTab(route.key)` to switch.
- **SDK 58** made `File.write()` in `expo-file-system` asynchronous. `await` it.
- **RN 0.88** types `Image.resolveAssetSource()` as possibly `undefined`.
