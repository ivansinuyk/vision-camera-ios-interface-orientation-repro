# vision-camera-ios-interface-orientation-repro

Minimal React Native reproduction for an iOS bug in
[`react-native-vision-camera`](https://github.com/mrousavy/react-native-vision-camera)
`orientationSource="interface"` /
`VisionCamera.createOrientationManager('interface')`.

## What bug this reproduces

On **iOS**, VisionCamera’s **interface** orientation manager does **not** update
when the app UI is **programmatically locked** to landscape (e.g. via
`react-native-orientation-director` → `UIWindowScene.requestGeometryUpdate`).

It only reacts to `UIDevice.orientationDidChangeNotification` (physical tilt).

**Android** updates correctly when the display/activity rotates.

### Expected vs actual

After programmatic `lockTo(landscapeRight)` while the phone stays physically
still in portrait:

| | Expected | Actual (unpatched iOS) |
|---|---|---|
| `OrientationManager` (`interface`) | `'left'` (VisionCamera mapping for landscapeRight) within ~2s | stays `'up'` / never updates until physical tilt |
| `<Camera orientationSource="interface" />` | preview follows UI landscape | preview stays as if portrait |
| Android | should **PASS** | — |

Orientation docs:
https://react-native-vision-camera.com/docs/guides/orientation

## Why a repo fallback (not a harness PR)

This requires a **programmatic interface orientation lock**
(`UIWindowScene.requestGeometryUpdate` / OrientationDirector) while the device
stays physically still. That is outside VisionCamera’s public API and is **not
expressible** with the current simple-camera harness alone.

## Stack

- React Native (latest stable template used at creation)
- `react-native-vision-camera` v5 (+ `react-native-nitro-modules`, `react-native-nitro-image`)
- `react-native-orientation-director` (programmatic interface lock)

## Run on a physical iPhone

Simulator is not enough for a convincing camera repro; use a real device.

```sh
npm install
cd ios && bundle install && bundle exec pod install && cd ..
npx react-native run-ios --device
```

1. Hold the phone in **portrait** (do not tilt).
2. Open the app; grant camera permission.
3. Tap **Lock landscape + start listening**.
4. Watch `currentOrientation` and the update log.
5. Optional: tap **Reset to portrait**.

### Expected on unpatched iOS

- UI rotates to landscape.
- VisionCamera interface manager stays `'up'` (or does not report `'left'` within ~2s) until you physically tilt the device.
- Camera preview orientation looks wrong relative to the locked UI.

### Expected on Android

- After the same lock, interface orientation updates when display rotation changes (should report landscape / `'left'` within ~2s).

## Reproduction field (for VisionCamera GitHub issue)

```
Reproduction repo: https://github.com/ivansinuyk/vision-camera-ios-interface-orientation-repro

Why not a harness PR: this requires a programmatic interface orientation lock
(UIWindowScene.requestGeometryUpdate / OrientationDirector) while the device
stays physically still. That is outside VisionCamera’s public API and is not
expressible with the current simple-camera harness alone.

How to reproduce:
1. Install deps + iOS pods
2. Run on a physical iPhone starting in portrait
3. Open app → lock landscapeRight + start interface OrientationManager
4. Expected: manager/callback reports 'left' (landscapeRight) within ~2s
5. Actual on unpatched iOS: stays 'up' until physical device tilt
6. Android: updates when display rotation changes
```

