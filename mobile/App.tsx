import {CameraView, useCameraPermissions} from 'expo-camera';
import * as Clipboard from 'expo-clipboard';
import {StatusBar} from 'expo-status-bar';
import {useCallback, useEffect, useRef, useState} from 'react';
import {
    ActivityIndicator,
    Alert,
    Pressable,
    ScrollView,
    StyleSheet,
    Text,
    View,
} from 'react-native';

import {
    SafeAreaView,
    SafeAreaProvider,
} from 'react-native-safe-area-context';

import {PhotoStrip} from './src/components/PhotoStrip';
import {solveQuestion} from './src/api/snapcodeApi';
import type {CapturedPhoto} from './src/types';

import {
    addWatchCommandListener,
    activateWatchBridge,
    updateWatchState,
} from './modules/snapcode-watch-bridge';

/**
 * Different Expo/iOS versions may expose different names.
 * Your iPhone currently reports:
 *
 * "Back Camera"
 * "Back Ultra Wide Camera"
 */
const WIDE_NAMES = [
    'Back Camera',
    'builtInWideAngleCamera',
];

const ULTRA_WIDE_NAMES = [
    'Back Ultra Wide Camera',
    'builtInUltraWideCamera',
];

function findMatchingLens(
    lenses: string[],
    possibleNames: string[]
): string | undefined {
    return lenses.find(lens => possibleNames.includes(lens));
}

function SnapCodeApp() {
    const cameraRef = useRef<CameraView>(null);

    // Prevent onAvailableLensesChanged from resetting the lens
    // every time the user manually switches 0.5x / 1x.
    const didChooseInitialLens = useRef(false);

    // Answer scrolling refs.
    // These are also used by the Apple Watch Digital Crown.
    const answerScrollRef = useRef<ScrollView>(null);
    const answerScrollY = useRef(0);
    const answerContentHeight = useRef(0);
    const answerViewportHeight = useRef(0);

    const [permission, requestPermission] = useCameraPermissions();

    const [cameraReady, setCameraReady] = useState(false);

    const [availableLenses, setAvailableLenses] = useState<string[]>([]);
    const [selectedLens, setSelectedLens] = useState<string | undefined>();

    const [photos, setPhotos] = useState<CapturedPhoto[]>([]);

    const [answer, setAnswer] = useState('');

    const [busy, setBusy] = useState(false);

    const [status, setStatus] = useState('Ready');

    /**
     * Capture one photo.
     */
    const capture = useCallback(async () => {
        if (!cameraReady || busy) {
            return;
        }

        try {
            setStatus('Capturing…');

            const picture = await cameraRef.current?.takePictureAsync({
                quality: 0.82,
                shutterSound: false,
            });

            if (!picture) {
                setStatus('Ready');
                return;
            }

            setPhotos(current => [
                ...current,
                {
                    id: `${Date.now()}-${Math.random()
                        .toString(16)
                        .slice(2)}`,
                    uri: picture.uri,
                    width: picture.width,
                    height: picture.height,
                },
            ]);

            setStatus('Ready');
        } catch (error) {
            setStatus('Capture failed');

            Alert.alert(
                'Capture failed',
                error instanceof Error
                    ? error.message
                    : 'Unknown camera error'
            );
        }
    }, [busy, cameraReady]);

    /**
     * Submit all currently captured photos.
     */
    const submit = useCallback(async () => {
        if (photos.length === 0 || busy) {
            return;
        }

        try {
            setBusy(true);

            setStatus(
                `Sending ${photos.length} photo${
                    photos.length === 1 ? '' : 's'
                }…`
            );

            // Start the new answer at the top.
            answerScrollY.current = 0;

            answerScrollRef.current?.scrollTo({
                y: 0,
                animated: false,
            });

            setAnswer('');

            const result = await solveQuestion(photos, {
                language: 'TypeScript',
                responseMode: 'code-only',
            });

            setAnswer(result.answer);

            setStatus('Answer ready');

            // Make sure the solution starts from the top.
            requestAnimationFrame(() => {
                answerScrollY.current = 0;

                answerScrollRef.current?.scrollTo({
                    y: 0,
                    animated: false,
                });
            });
        } catch (error) {
            setStatus('Error');

            Alert.alert(
                'Unable to solve',
                error instanceof Error
                    ? error.message
                    : 'Unknown error'
            );
        } finally {
            setBusy(false);
        }
    }, [busy, photos]);

    /**
     * Undo:
     *
     * If we're currently looking at a solution,
     * close the solution and return to camera mode.
     *
     * Also remove the most recently captured photo.
     */
    const undo = useCallback(() => {
        setPhotos(current => current.slice(0, -1));

        setAnswer('');

        setStatus('Ready');

        answerScrollY.current = 0;

        answerScrollRef.current?.scrollTo({
            y: 0,
            animated: false,
        });
    }, []);

    /**
     * Clear everything and return to camera mode.
     */
    const clear = useCallback(() => {
        setPhotos([]);

        setAnswer('');

        setStatus('Ready');

        answerScrollY.current = 0;

        answerScrollRef.current?.scrollTo({
            y: 0,
            animated: false,
        });
    }, []);

    /**
     * Apple Watch Digital Crown scrolling.
     */
    const scrollAnswer = useCallback((delta: number) => {
        const PIXELS_PER_CROWN_UNIT = 90;

        const movement =
            delta * PIXELS_PER_CROWN_UNIT;

        const maxScroll = Math.max(
            0,
            answerContentHeight.current -
            answerViewportHeight.current
        );

        const nextY = Math.min(
            maxScroll,
            Math.max(
                0,
                answerScrollY.current + movement
            )
        );

        answerScrollY.current = nextY;

        answerScrollRef.current?.scrollTo({
            y: nextY,
            animated: false,
        });
    }, []);

    /**
     * Activate Apple Watch bridge.
     */
    useEffect(() => {
        activateWatchBridge();

        const subscription =
            addWatchCommandListener(
                ({command, delta}) => {
                    if (command === 'capture') {
                        void capture();
                    }

                    if (command === 'submit') {
                        void submit();
                    }

                    if (command === 'undo') {
                        undo();
                    }

                    if (command === 'clear') {
                        clear();
                    }

                    if (
                        command === 'scroll' &&
                        typeof delta === 'number'
                    ) {
                        scrollAnswer(delta);
                    }
                }
            );

        return () => {
            subscription?.remove();
        };
    }, [
        capture,
        clear,
        scrollAnswer,
        submit,
        undo,
    ]);

    /**
     * Send current state to Apple Watch.
     */
    useEffect(() => {
        updateWatchState(
            photos.length,
            status
        );
    }, [photos.length, status]);

    /**
     * Camera permission still loading.
     */
    if (!permission) {
        return (
            <View style={styles.loading}>
                <ActivityIndicator/>
            </View>
        );
    }

    /**
     * Camera permission not granted.
     */
    if (!permission.granted) {
        return (
            <SafeAreaView
                style={styles.permissionScreen}
            >
                <StatusBar style="light"/>

                <Text style={styles.title}>
                    SnapCode
                </Text>

                <Text
                    style={styles.permissionText}
                >
                    Camera access is needed to capture
                    programming practice questions.
                </Text>

                <Pressable
                    style={styles.primaryButton}
                    onPress={requestPermission}
                >
                    <Text
                        style={styles.primaryText}
                    >
                        Allow Camera
                    </Text>
                </Pressable>
            </SafeAreaView>
        );
    }

    /**
     * Find the actual physical camera names
     * reported by this particular iPhone.
     */
    const ultraWideLens =
        findMatchingLens(
            availableLenses,
            ULTRA_WIDE_NAMES
        );

    const wideLens =
        findMatchingLens(
            availableLenses,
            WIDE_NAMES
        );

    const hasUltraWide =
        Boolean(ultraWideLens);

    const showingSolution =
        answer.trim().length > 0;

    /**
     * =====================================================
     * FULL SCREEN SOLUTION MODE
     * =====================================================
     *
     * Once Gemini returns an answer:
     *
     * - Camera disappears
     * - Photo strip disappears
     * - Submit disappears
     * - Almost entire screen becomes code viewer
     */
    if (showingSolution) {
        return (
            <SafeAreaView
                style={styles.solutionScreen}
            >
                <StatusBar style="light"/>

                {/* Solution Header */}
                <View
                    style={styles.solutionHeader}
                >
                    <View>
                        <Text
                            style={styles.solutionTitle}
                        >
                            Solution
                        </Text>

                        <Text
                            style={styles.solutionStatus}
                        >
                            {status}
                        </Text>
                    </View>

                    <Pressable
                        style={styles.copyButtonLarge}
                        onPress={() =>
                            Clipboard.setStringAsync(
                                answer
                            )
                        }
                    >
                        <Text
                            style={styles.copyTextLarge}
                        >
                            Copy
                        </Text>
                    </Pressable>
                </View>

                {/* Full Screen Answer */}
                <ScrollView
                    ref={answerScrollRef}
                    style={styles.solutionScroll}
                    contentContainerStyle={
                        styles.solutionContent
                    }
                    showsVerticalScrollIndicator
                    onScroll={event => {
                        answerScrollY.current =
                            event.nativeEvent
                                .contentOffset.y;
                    }}
                    scrollEventThrottle={16}
                    onContentSizeChange={(
                        _width,
                        height
                    ) => {
                        answerContentHeight.current =
                            height;
                    }}
                    onLayout={event => {
                        answerViewportHeight.current =
                            event.nativeEvent.layout.height;
                    }}
                >
                    <Text
                        selectable
                        style={styles.solutionText}
                    >
                        {answer}
                    </Text>
                </ScrollView>

                {/* Bottom Controls */}
                <View
                    style={
                        styles.solutionBottomBar
                    }
                >
                    <Pressable
                        style={
                            styles.solutionSecondaryButton
                        }
                        onPress={undo}
                    >
                        <Text
                            style={
                                styles.solutionSecondaryText
                            }
                        >
                            Undo
                        </Text>
                    </Pressable>

                    <Pressable
                        style={
                            styles.solutionClearButton
                        }
                        onPress={clear}
                    >
                        <Text
                            style={
                                styles.solutionClearText
                            }
                        >
                            Clear
                        </Text>
                    </Pressable>
                </View>
            </SafeAreaView>
        );
    }

    /**
     * =====================================================
     * CAMERA / CAPTURE MODE
     * =====================================================
     */
    return (
        <SafeAreaView
            style={styles.screen}
        >
            <StatusBar style="light"/>

            {/* Header */}
            <View style={styles.header}>
                <View>
                    <Text style={styles.title}>
                        SnapCode
                    </Text>

                    <Text style={styles.status}>
                        {status}
                    </Text>
                </View>

                <Text style={styles.counter}>
                    {photos.length} photo
                    {photos.length === 1
                        ? ''
                        : 's'}
                </Text>
            </View>

            {/* Camera */}
            <View
                style={styles.cameraFrame}
            >
                <CameraView
                    key={selectedLens ?? 'default-camera'}
                    ref={cameraRef}
                    style={StyleSheet.absoluteFill}
                    facing="back"
                    selectedLens={selectedLens}
                    onCameraReady={() => {
                        setCameraReady(true);

                        console.log(
                            'CAMERA READY:',
                            selectedLens ?? 'default'
                        );
                    }}
                    onAvailableLensesChanged={({lenses}) => {
                        console.log(
                            'AVAILABLE LENSES:',
                            lenses
                        );

                        // Keep every back-camera lens we have discovered.
                        // This prevents the 0.5x button from disappearing
                        // after switching cameras.
                        setAvailableLenses(current => {
                            return Array.from(
                                new Set([
                                    ...current,
                                    ...lenses,
                                ])
                            );
                        });

                        const ultra =
                            findMatchingLens(
                                lenses,
                                ULTRA_WIDE_NAMES
                            ) ??
                            findMatchingLens(
                                availableLenses,
                                ULTRA_WIDE_NAMES
                            );

                        const wide =
                            findMatchingLens(
                                lenses,
                                WIDE_NAMES
                            ) ??
                            findMatchingLens(
                                availableLenses,
                                WIDE_NAMES
                            );

                        // IMPORTANT:
                        // Only automatically select a lens ONCE.
                        //
                        // After this, pressing 0.5x or 1x
                        // controls the camera.
                        if (!didChooseInitialLens.current) {
                            didChooseInitialLens.current = true;

                            if (ultra) {
                                console.log(
                                    'DEFAULTING TO 0.5x:',
                                    ultra
                                );

                                setSelectedLens(ultra);
                            } else if (wide) {
                                console.log(
                                    'DEFAULTING TO 1x:',
                                    wide
                                );

                                setSelectedLens(wide);
                            } else if (lenses.length > 0) {
                                console.log(
                                    'DEFAULTING TO:',
                                    lenses[0]
                                );

                                setSelectedLens(lenses[0]);
                            }
                        }
                    }}
                />

                {/* Lens Selector */}
                <View style={styles.lensPicker}>
                    {ultraWideLens && (
                        <Pressable
                            onPress={() => {
                                console.log(
                                    'SWITCHING TO 0.5x:',
                                    ultraWideLens
                                );

                                setSelectedLens(
                                    ultraWideLens
                                );
                            }}
                            style={[
                                styles.lensButton,
                                selectedLens ===
                                ultraWideLens &&
                                styles.lensButtonActive,
                            ]}
                        >
                            <Text
                                style={[
                                    styles.lensText,
                                    selectedLens ===
                                    ultraWideLens &&
                                    styles.lensTextActive,
                                ]}
                            >
                                0.5×
                            </Text>
                        </Pressable>
                    )}

                    {wideLens && (
                        <Pressable
                            onPress={() => {
                                console.log(
                                    'SWITCHING TO 1x:',
                                    wideLens
                                );

                                setSelectedLens(
                                    wideLens
                                );
                            }}
                            style={[
                                styles.lensButton,
                                selectedLens ===
                                wideLens &&
                                styles.lensButtonActive,
                            ]}
                        >
                            <Text
                                style={[
                                    styles.lensText,
                                    selectedLens ===
                                    wideLens &&
                                    styles.lensTextActive,
                                ]}
                            >
                                1×
                            </Text>
                        </Pressable>
                    )}
                </View>

                {/* Capture Button */}
                <Pressable
                    style={styles.captureButton}
                    onPress={capture}
                    disabled={
                        !cameraReady || busy
                    }
                >
                    <View
                        style={styles.captureInner}
                    />
                </Pressable>
            </View>

            {/* Photo Queue */}
            <View
                style={styles.queueSection}
            >
                <PhotoStrip
                    photos={photos}
                    onRemove={id =>
                        setPhotos(current =>
                            current.filter(
                                photo =>
                                    photo.id !== id
                            )
                        )
                    }
                />

                <View
                    style={styles.actionRow}
                >
                    <Pressable
                        style={
                            styles.secondaryButton
                        }
                        onPress={undo}
                        disabled={
                            photos.length === 0 ||
                            busy
                        }
                    >
                        <Text
                            style={
                                styles.secondaryText
                            }
                        >
                            Undo
                        </Text>
                    </Pressable>

                    <Pressable
                        style={
                            styles.secondaryButton
                        }
                        onPress={clear}
                        disabled={
                            photos.length === 0 ||
                            busy
                        }
                    >
                        <Text
                            style={
                                styles.secondaryText
                            }
                        >
                            Clear
                        </Text>
                    </Pressable>

                    <Pressable
                        style={[
                            styles.submitButton,
                            (photos.length === 0 ||
                                busy) &&
                            styles.disabled,
                        ]}
                        onPress={submit}
                        disabled={
                            photos.length === 0 ||
                            busy
                        }
                    >
                        {busy ? (
                            <ActivityIndicator
                                color="white"
                            />
                        ) : (
                            <Text
                                style={
                                    styles.submitText
                                }
                            >
                                Submit (
                                {photos.length})
                            </Text>
                        )}
                    </Pressable>
                </View>
            </View>

            {/* Waiting / instructions area */}
            <View
                style={styles.readyPanel}
            >
                <Text
                    style={styles.readyTitle}
                >
                    Ready
                </Text>

                <Text
                    style={styles.readyText}
                >
                    Capture one or more images of
                    the programming question, then
                    tap Submit.
                </Text>
            </View>
        </SafeAreaView>
    );
}

/**
 * =====================================================
 * STYLES
 * =====================================================
 */
const styles =
    StyleSheet.create({
        /**
         * Main screen
         */
        screen: {
            flex: 1,
            backgroundColor: '#0b0d10',
        },

        loading: {
            flex: 1,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: '#0b0d10',
        },

        permissionScreen: {
            flex: 1,
            alignItems: 'center',
            justifyContent: 'center',
            padding: 28,
            backgroundColor: '#0b0d10',
            gap: 18,
        },

        permissionText: {
            color: '#b5bac3',
            fontSize: 16,
            textAlign: 'center',
        },

        /**
         * Header
         */
        header: {
            paddingHorizontal: 16,
            paddingVertical: 10,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent:
                'space-between',
        },

        title: {
            color: 'white',
            fontSize: 23,
            fontWeight: '800',
        },

        status: {
            color: '#8d96a5',
            marginTop: 2,
            fontSize: 12,
        },

        counter: {
            color: '#c7ccd4',
            fontSize: 13,
            fontWeight: '600',
        },

        /**
         * Camera
         */
        cameraFrame: {
            height: '48%',
            marginHorizontal: 12,
            borderRadius: 18,
            overflow: 'hidden',
            backgroundColor: '#171a20',
        },

        /**
         * 0.5x / 1x selector
         */
        lensPicker: {
            position: 'absolute',
            top: 12,
            alignSelf: 'center',
            flexDirection: 'row',
            gap: 8,
            padding: 4,
            borderRadius: 18,
            backgroundColor:
                'rgba(0,0,0,0.55)',
        },

        lensButton: {
            paddingHorizontal: 12,
            paddingVertical: 7,
            borderRadius: 14,
        },

        lensButtonActive: {
            backgroundColor: '#ffffff',
        },

        lensText: {
            color: '#dce0e6',
            fontWeight: '800',
        },

        lensTextActive: {
            color: '#101216',
        },

        /**
         * Camera shutter
         */
        captureButton: {
            position: 'absolute',
            bottom: 13,
            alignSelf: 'center',
            width: 64,
            height: 64,
            borderRadius: 32,
            borderWidth: 4,
            borderColor: 'white',
            alignItems: 'center',
            justifyContent: 'center',
        },

        captureInner: {
            width: 48,
            height: 48,
            borderRadius: 24,
            backgroundColor: 'white',
        },

        /**
         * Photo queue
         */
        queueSection: {
            paddingHorizontal: 14,
            paddingTop: 7,
        },

        actionRow: {
            flexDirection: 'row',
            gap: 8,
            alignItems: 'center',
        },

        /**
         * Buttons
         */
        primaryButton: {
            backgroundColor: '#2f6fed',
            borderRadius: 12,
            paddingHorizontal: 18,
            paddingVertical: 13,
        },

        primaryText: {
            color: 'white',
            fontWeight: '800',
        },

        secondaryButton: {
            borderWidth: 1,
            borderColor: '#303641',
            borderRadius: 11,
            paddingVertical: 11,
            paddingHorizontal: 14,
        },

        secondaryText: {
            color: '#d9dde4',
            fontWeight: '700',
        },

        submitButton: {
            marginLeft: 'auto',
            minWidth: 120,
            alignItems: 'center',
            backgroundColor: '#2f6fed',
            borderRadius: 11,
            paddingVertical: 12,
            paddingHorizontal: 15,
        },

        submitText: {
            color: 'white',
            fontWeight: '800',
        },

        disabled: {
            opacity: 0.42,
        },

        /**
         * Camera mode bottom info
         */
        readyPanel: {
            flex: 1,
            marginHorizontal: 14,
            marginTop: 10,
            marginBottom: 12,
            backgroundColor: '#12151a',
            borderWidth: 1,
            borderColor: '#242a33',
            borderRadius: 16,
            padding: 14,
        },

        readyTitle: {
            color: 'white',
            fontWeight: '800',
            fontSize: 15,
        },

        readyText: {
            color: '#8d96a5',
            fontSize: 13,
            lineHeight: 19,
            marginTop: 5,
        },

        /**
         * =================================================
         * FULL SCREEN SOLUTION MODE
         * =================================================
         */
        solutionScreen: {
            flex: 1,
            backgroundColor: '#0b0d10',
        },

        solutionHeader: {
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent:
                'space-between',
            paddingHorizontal: 16,
            paddingVertical: 12,
            borderBottomWidth:
            StyleSheet.hairlineWidth,
            borderBottomColor: '#303641',
            backgroundColor: '#0b0d10',
        },

        solutionTitle: {
            color: 'white',
            fontSize: 23,
            fontWeight: '800',
        },

        solutionStatus: {
            color: '#8d96a5',
            fontSize: 12,
            marginTop: 2,
        },

        solutionScroll: {
            flex: 1,
        },

        solutionContent: {
            paddingHorizontal: 16,
            paddingTop: 16,
            paddingBottom: 40,
        },

        solutionText: {
            color: '#e6e9ee',
            fontFamily: 'Courier',
            fontSize: 14,
            lineHeight: 21,
        },

        copyButtonLarge: {
            paddingHorizontal: 15,
            paddingVertical: 9,
            borderRadius: 10,
            backgroundColor: '#252b34',
        },

        copyTextLarge: {
            color: '#ffffff',
            fontSize: 13,
            fontWeight: '800',
        },

        solutionBottomBar: {
            flexDirection: 'row',
            gap: 10,
            paddingHorizontal: 14,
            paddingTop: 10,
            paddingBottom: 12,
            borderTopWidth:
            StyleSheet.hairlineWidth,
            borderTopColor: '#303641',
            backgroundColor: '#0b0d10',
        },

        solutionSecondaryButton: {
            flex: 1,
            alignItems: 'center',
            borderWidth: 1,
            borderColor: '#303641',
            borderRadius: 11,
            paddingVertical: 13,
        },

        solutionSecondaryText: {
            color: '#d9dde4',
            fontWeight: '800',
        },

        solutionClearButton: {
            flex: 1,
            alignItems: 'center',
            backgroundColor: '#2f6fed',
            borderRadius: 11,
            paddingVertical: 13,
        },

        solutionClearText: {
            color: 'white',
            fontWeight: '800',
        },
    });

export default function App() {
    return (
        <SafeAreaProvider>
            <SnapCodeApp/>
        </SafeAreaProvider>
    );
}