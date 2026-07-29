/**
 * Minimal repro: VisionCamera interface OrientationManager vs programmatic UI lock.
 * @format
 */

import React, {useCallback, useEffect, useRef, useState} from 'react';
import {
  Platform,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import RNOrientationDirector, {
  Orientation,
  OrientationType,
} from 'react-native-orientation-director';
import {
  Camera,
  type CameraOrientation,
  type OrientationManager,
  useCameraPermission,
  VisionCamera,
} from 'react-native-vision-camera';

/** VisionCamera maps UIInterfaceOrientation landscapeRight → 'left'. */
const EXPECTED_AFTER_LANDSCAPE_RIGHT: CameraOrientation = 'left';
const EXPECTED_WITHIN_MS = 2000;

type LogEntry = {
  t: string;
  orientation: CameraOrientation | '(undefined)';
};

function nowStamp(): string {
  const d = new Date();
  return d.toISOString().split('T')[1]?.replace('Z', '') ?? String(Date.now());
}

function App() {
  const {hasPermission, requestPermission} = useCameraPermission();
  const managerRef = useRef<OrientationManager | null>(null);
  const startedAtRef = useRef<number | null>(null);

  const [listening, setListening] = useState(false);
  const [currentOrientation, setCurrentOrientation] = useState<
    CameraOrientation | undefined
  >(undefined);
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [receivedExpectedWithinWindow, setReceivedExpectedWithinWindow] =
    useState<boolean | null>(null);

  useEffect(() => {
    if (!hasPermission) {
      requestPermission();
    }
  }, [hasPermission, requestPermission]);

  useEffect(() => {
    return () => {
      try {
        managerRef.current?.stopOrientationUpdates();
      } catch {
        // ignore
      }
      managerRef.current = null;
    };
  }, []);

  const appendLog = useCallback((orientation: CameraOrientation | undefined) => {
    const entry: LogEntry = {
      t: nowStamp(),
      orientation: orientation ?? '(undefined)',
    };
    setLogs(prev => [entry, ...prev].slice(0, 40));
  }, []);

  const onOrientationChanged = useCallback(
    (orientation: CameraOrientation) => {
      setCurrentOrientation(orientation);
      appendLog(orientation);

      const startedAt = startedAtRef.current;
      if (
        startedAt != null &&
        orientation === EXPECTED_AFTER_LANDSCAPE_RIGHT &&
        Date.now() - startedAt <= EXPECTED_WITHIN_MS
      ) {
        setReceivedExpectedWithinWindow(true);
      }
    },
    [appendLog],
  );

  const lockLandscapeAndListen = useCallback(() => {
    try {
      managerRef.current?.stopOrientationUpdates();
    } catch {
      // ignore
    }

    setLogs([]);
    setReceivedExpectedWithinWindow(null);
    startedAtRef.current = Date.now();

    // Programmatic interface lock (UIWindowScene.requestGeometryUpdate under the hood).
    // Keep the physical device still in portrait to isolate the bug.
    RNOrientationDirector.lockTo(
      Orientation.landscapeRight,
      OrientationType.interface,
    );

    const manager = VisionCamera.createOrientationManager('interface');
    managerRef.current = manager;
    setCurrentOrientation(manager.currentOrientation);
    appendLog(manager.currentOrientation);
    manager.startOrientationUpdates(onOrientationChanged);
    setListening(true);

    setTimeout(() => {
      setReceivedExpectedWithinWindow(prev => {
        if (prev === true) {
          return true;
        }
        const current = managerRef.current?.currentOrientation;
        return current === EXPECTED_AFTER_LANDSCAPE_RIGHT;
      });
    }, EXPECTED_WITHIN_MS);
  }, [appendLog, onOrientationChanged]);

  const resetToPortrait = useCallback(() => {
    try {
      managerRef.current?.stopOrientationUpdates();
    } catch {
      // ignore
    }
    managerRef.current = null;
    startedAtRef.current = null;
    setListening(false);
    setReceivedExpectedWithinWindow(null);
    RNOrientationDirector.lockTo(
      Orientation.portrait,
      OrientationType.interface,
    );
  }, []);

  const verdictLabel =
    receivedExpectedWithinWindow == null
      ? 'pending'
      : receivedExpectedWithinWindow
        ? 'PASS (got left within ~2s)'
        : 'FAIL (did not get left within ~2s)';

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.root}>
        <View style={styles.preview}>
          {hasPermission ? (
            <Camera
              style={StyleSheet.absoluteFill}
              isActive={true}
              device="back"
              orientationSource="interface"
            />
          ) : (
            <View style={styles.permissionBox}>
              <Text style={styles.mono}>Camera permission required</Text>
              <Pressable style={styles.button} onPress={requestPermission}>
                <Text style={styles.buttonText}>Request permission</Text>
              </Pressable>
            </View>
          )}
        </View>

        <ScrollView
          style={styles.panel}
          contentContainerStyle={styles.panelContent}>
          <Text style={styles.title}>VC interface orientation repro</Text>
          <Text style={styles.mono}>platform: {Platform.OS}</Text>
          <Text style={styles.mono}>
            listening: {listening ? 'yes' : 'no'}
          </Text>
          <Text style={styles.mono}>
            currentOrientation: {currentOrientation ?? '(undefined)'}
          </Text>
          <Text style={styles.mono}>
            expected after landscapeRight lock: {EXPECTED_AFTER_LANDSCAPE_RIGHT}
          </Text>
          <Text style={styles.mono}>result: {verdictLabel}</Text>

          <Pressable style={styles.button} onPress={lockLandscapeAndListen}>
            <Text style={styles.buttonText}>
              Lock landscape + start listening
            </Text>
          </Pressable>
          <Pressable
            style={[styles.button, styles.secondary]}
            onPress={resetToPortrait}>
            <Text style={styles.buttonText}>Reset to portrait</Text>
          </Pressable>

          <Text style={styles.section}>orientation updates</Text>
          {logs.length === 0 ? (
            <Text style={styles.mono}>(none yet)</Text>
          ) : (
            logs.map((entry, i) => (
              <Text key={`${entry.t}-${i}`} style={styles.mono}>
                {entry.t} → {entry.orientation}
              </Text>
            ))
          )}
        </ScrollView>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {flex: 1, backgroundColor: '#111'},
  root: {flex: 1},
  preview: {flex: 1, backgroundColor: '#000'},
  permissionBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  panel: {maxHeight: '48%', backgroundColor: '#1a1a1a'},
  panelContent: {padding: 12, gap: 6},
  title: {color: '#fff', fontSize: 16, fontWeight: '600', marginBottom: 4},
  section: {
    color: '#aaa',
    fontSize: 13,
    marginTop: 8,
    textTransform: 'uppercase',
  },
  mono: {color: '#ddd', fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace', fontSize: 12},
  button: {
    marginTop: 8,
    backgroundColor: '#2b6cb0',
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 6,
  },
  secondary: {backgroundColor: '#4a5568'},
  buttonText: {color: '#fff', textAlign: 'center', fontWeight: '600'},
});

export default App;
