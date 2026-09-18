import {CameraView, useCameraPermissions} from 'expo-camera';
import * as Clipboard from 'expo-clipboard';
import {File} from 'expo-file-system';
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
    SafeAreaProvider,
    SafeAreaView,
} from 'react-native-safe-area-context';

import {solveQuestion} from './src/api/snapcodeApi';
import {PhotoStrip} from './src/components/PhotoStrip';
import type {CapturedPhoto} from './src/types';
import {
    analyzeProblemText,
    isSameProblem,
    isSameView,
    textSimilarity,
} from './src/autoScan/problemDetector';
import {
    isVisionOcrAvailable,
    recognizeText,
} from './modules/snapcode-vision-ocr';

const WIDE_NAMES = [
    'Back Camera',
    'builtInWideAngleCamera',
];

const ULTRA_WIDE_NAMES = [
    'Back Ultra Wide Camera',
    'builtInUltraWideCamera',
];

const AUTO_SCAN_INTERVAL_MS = 1800;
const STABLE_SCANS_REQUIRED = 2;
const COLLECTION_IDLE_MS = 2600;
const MAX_IMAGES = 8;

type AutoCandidate = {
    problemText: string;
    count: number;
};

type AutoSession = {
    problemFingerprint: string;
    photos: CapturedPhoto[];
    viewTexts: string[];
    lastChangeAt: number;
};

function findMatchingLens(
    lenses: string[],
    possibleNames: string[]
): string | undefined {
    return lenses.find(lens => possibleNames.includes(lens));
}

function makePhoto(
    picture: {
        uri: string;
        width?: number;
        height?: number;
    }
): CapturedPhoto {
    return {
        id: `${Date.now()}-${Math.random()
            .toString(16)
            .slice(2)}`,
        uri: picture.uri,
        width: picture.width,
        height: picture.height,
    };
}

function deleteTemporaryFrame(uri: string): void {
    try {
        new File(uri).delete();
    } catch {
        // Camera cache cleanup is best-effort.
    }
}

function SnapCodeApp() {
    const cameraRef = useRef<CameraView>(null);
    const didChooseInitialLens = useRef(false);

    const [permission, requestPermission] = useCameraPermissions();
    const [cameraReady, setCameraReady] = useState(false);
    const [availableLenses, setAvailableLenses] = useState<string[]>([]);
    const [selectedLens, setSelectedLens] = useState<string | undefined>();

    const [photos, setPhotos] = useState<CapturedPhoto[]>([]);
    const [answer, setAnswer] = useState('');
    const [busy, setBusy] = useState(false);
    const [status, setStatus] = useState('Ready');

    const [autoScan, setAutoScan] = useState(false);
    const [autoStatus, setAutoStatus] = useState('Auto Scan off');

    const busyRef = useRef(false);
    const cameraReadyRef = useRef(false);
    const autoScanRef = useRef(false);
    const scanInProgressRef = useRef(false);
    const candidateRef = useRef<AutoCandidate | null>(null);
    const autoSessionRef = useRef<AutoSession | null>(null);
    const lastSolvedFingerprintRef = useRef('');

    const answerScrollRef = useRef<ScrollView>(null);

    useEffect(() => {
        busyRef.current = busy;
    }, [busy]);

    useEffect(() => {
        cameraReadyRef.current = cameraReady;
    }, [cameraReady]);

    useEffect(() => {
        autoScanRef.current = autoScan;
    }, [autoScan]);

    useEffect(() => {
        setCameraReady(false);
    }, [selectedLens]);

    const captureHighQualityPhoto = useCallback(async (): Promise<CapturedPhoto | null> => {
        if (!cameraReadyRef.current || busyRef.current) {
            return null;
        }

        const picture = await cameraRef.current?.takePictureAsync({
            quality: 0.88,
            shutterSound: false,
        });

        return picture ? makePhoto(picture) : null;
    }, []);

    const solvePhotos = useCallback(async (
        batch: CapturedPhoto[],
        origin: 'manual' | 'auto',
        autoFingerprint?: string
    ) => {
        if (batch.length === 0 || busyRef.current) {
            return;
        }

        setBusy(true);
        busyRef.current = true;
        setStatus(
            `Sending ${batch.length} photo${batch.length === 1 ? '' : 's'}…`
        );
        setAnswer('');

        try {
            const result = await solveQuestion(batch, {
                language: 'TypeScript',
                responseMode: 'code-only',
            });

            setAnswer(result.answer);
            setStatus('Answer ready');
            setAutoStatus(
                autoScanRef.current
                    ? 'Watching for the next problem…'
                    : 'Auto Scan off'
            );

            if (origin === 'auto' && autoFingerprint) {
                lastSolvedFingerprintRef.current = autoFingerprint;
            }

            requestAnimationFrame(() => {
                answerScrollRef.current?.scrollTo({
                    y: 0,
                    animated: false,
                });
            });
        } catch (error) {
            setStatus('Error');
            setAutoStatus(
                autoScanRef.current
                    ? 'Solve failed · still watching'
                    : 'Auto Scan off'
            );

            Alert.alert(
                'Unable to solve',
                error instanceof Error
                    ? error.message
                    : 'Unknown error'
            );
        } finally {
            autoSessionRef.current = null;
            setBusy(false);
            busyRef.current = false;
        }
    }, []);

    const capture = useCallback(async () => {
        if (!cameraReadyRef.current || busyRef.current || scanInProgressRef.current) {
            return;
        }

        try {
            setStatus('Capturing…');
            const photo = await captureHighQualityPhoto();

            if (!photo) {
                setStatus('Ready');
                return;
            }

            setPhotos(current => [...current, photo].slice(-MAX_IMAGES));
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
    }, [captureHighQualityPhoto]);

    const submit = useCallback(() => {
        void solvePhotos(photos, 'manual');
    }, [photos, solvePhotos]);

    const undo = useCallback(() => {
        setPhotos(current => current.slice(0, -1));
        setAnswer('');
        setStatus('Ready');
        autoSessionRef.current = null;
        candidateRef.current = null;
    }, []);

    const clear = useCallback(() => {
        setPhotos([]);
        setAnswer('');
        setStatus('Ready');
        autoSessionRef.current = null;
        candidateRef.current = null;
        setAutoStatus(
            autoScanRef.current
                ? 'Watching for a new problem…'
                : 'Auto Scan off'
        );
    }, []);

    const performAutoScan = useCallback(async () => {
        if (
            !autoScanRef.current ||
            !cameraReadyRef.current ||
            busyRef.current ||
            scanInProgressRef.current
        ) {
            return;
        }

        scanInProgressRef.current = true;
        let scanUri: string | null = null;

        try {
            const scanPicture = await cameraRef.current?.takePictureAsync({
                quality: 0.28,
                shutterSound: false,
            });

            if (!scanPicture) {
                return;
            }

            scanUri = scanPicture.uri;
            const ocrText = await recognizeText(scanPicture.uri);
            const analysis = analyzeProblemText(ocrText);

            if (!analysis.likelyProgrammingProblem) {
                candidateRef.current = null;
                setAutoStatus('Watching · no coding problem detected');
                return;
            }

            const session = autoSessionRef.current;

            if (session) {
                const lastViewText =
                    session.viewTexts[session.viewTexts.length - 1] ?? '';

                if (
                    !isSameView(analysis.normalizedText, lastViewText) &&
                    session.photos.length < MAX_IMAGES
                ) {
                    const photo = await captureHighQualityPhoto();

                    if (photo) {
                        session.photos.push(photo);
                        session.viewTexts.push(analysis.normalizedText);
                        session.lastChangeAt = Date.now();
                        setPhotos([...session.photos]);
                        setAutoStatus(
                            `Problem detected · collected ${session.photos.length} view${session.photos.length === 1 ? '' : 's'}`
                        );
                    }

                    return;
                }

                if (Date.now() - session.lastChangeAt >= COLLECTION_IDLE_MS) {
                    const batch = [...session.photos];
                    const fingerprint = session.problemFingerprint;
                    autoSessionRef.current = null;
                    setAutoStatus(
                        `Solving ${batch.length} collected view${batch.length === 1 ? '' : 's'}…`
                    );
                    void solvePhotos(batch, 'auto', fingerprint);
                }

                return;
            }

            const lastSolved = lastSolvedFingerprintRef.current;
            if (
                lastSolved &&
                isSameProblem(analysis.problemText, lastSolved)
            ) {
                candidateRef.current = null;
                setAutoStatus('Watching for the next problem…');
                return;
            }

            const candidate = candidateRef.current;

            if (
                candidate &&
                textSimilarity(candidate.problemText, analysis.problemText) >= 0.72
            ) {
                candidate.count += 1;
                candidate.problemText = analysis.problemText;
            } else {
                candidateRef.current = {
                    problemText: analysis.problemText,
                    count: 1,
                };
            }

            const confirmed = candidateRef.current;
            if (!confirmed || confirmed.count < STABLE_SCANS_REQUIRED) {
                setAutoStatus('Possible problem detected · verifying…');
                return;
            }

            const photo = await captureHighQualityPhoto();
            if (!photo) {
                return;
            }

            const newSession: AutoSession = {
                problemFingerprint: analysis.problemText,
                photos: [photo],
                viewTexts: [analysis.normalizedText],
                lastChangeAt: Date.now(),
            };

            autoSessionRef.current = newSession;
            candidateRef.current = null;

            setAnswer('');
            setPhotos([photo]);
            setStatus('Problem detected');
            setAutoStatus('Problem detected · collecting visible files…');
        } catch (error) {
            setAutoStatus(
                error instanceof Error
                    ? `Auto Scan error: ${error.message}`
                    : 'Auto Scan error'
            );
        } finally {
            if (scanUri) {
                deleteTemporaryFrame(scanUri);
            }
            scanInProgressRef.current = false;
        }
    }, [captureHighQualityPhoto, solvePhotos]);

    useEffect(() => {
        if (!autoScan) {
            return;
        }

        void performAutoScan();

        const interval = setInterval(() => {
            void performAutoScan();
        }, AUTO_SCAN_INTERVAL_MS);

        return () => {
            clearInterval(interval);
        };
    }, [autoScan, performAutoScan]);

    const toggleAutoScan = useCallback(() => {
        if (autoScanRef.current) {
            setAutoScan(false);
            autoScanRef.current = false;
            autoSessionRef.current = null;
            candidateRef.current = null;
            setAutoStatus('Auto Scan off');
            return;
        }

        if (!isVisionOcrAvailable()) {
            Alert.alert(
                'Native build required',
                'Automatic problem detection uses Apple Vision OCR and is not available in Expo Go. Build/install the SnapCode iOS development app first.'
            );
            return;
        }

        candidateRef.current = null;
        autoSessionRef.current = null;
        setAutoScan(true);
        autoScanRef.current = true;
        setAutoStatus('Watching for a programming problem…');
    }, []);

    if (!permission) {
        return (
            <View style={styles.loading}>
                <ActivityIndicator/>
            </View>
        );
    }

    if (!permission.granted) {
        return (
            <SafeAreaView style={styles.permissionScreen}>
                <StatusBar style="light"/>
                <Text style={styles.title}>SnapCode</Text>
                <Text style={styles.permissionText}>
                    Camera access is needed to detect and capture programming practice questions.
                </Text>
                <Pressable
                    style={styles.primaryButton}
                    onPress={requestPermission}
                >
                    <Text style={styles.primaryText}>Allow Camera</Text>
                </Pressable>
            </SafeAreaView>
        );
    }

    const ultraWideLens = findMatchingLens(
        availableLenses,
        ULTRA_WIDE_NAMES
    );
    const wideLens = findMatchingLens(
        availableLenses,
        WIDE_NAMES
    );

    const showingSolution = answer.trim().length > 0;

    const camera = (
        <CameraView
            key={selectedLens ?? 'default-camera'}
            ref={cameraRef}
            style={StyleSheet.absoluteFill}
            facing="back"
            selectedLens={selectedLens}
            onCameraReady={() => {
                setCameraReady(true);
            }}
            onAvailableLensesChanged={({lenses}) => {
                setAvailableLenses(current =>
                    Array.from(new Set([...current, ...lenses]))
                );

                if (didChooseInitialLens.current) {
                    return;
                }

                didChooseInitialLens.current = true;

                const ultra =
                    findMatchingLens(lenses, ULTRA_WIDE_NAMES) ??
                    findMatchingLens(availableLenses, ULTRA_WIDE_NAMES);

                const wide =
                    findMatchingLens(lenses, WIDE_NAMES) ??
                    findMatchingLens(availableLenses, WIDE_NAMES);

                setSelectedLens(
                    ultra ??
                    wide ??
                    lenses[0]
                );
            }}
        />
    );

    if (showingSolution) {
        return (
            <SafeAreaView style={styles.solutionScreen}>
                <StatusBar style="light"/>

                <View style={styles.backgroundCamera}>
                    {camera}
                </View>
                <View
                    pointerEvents="none"
                    style={styles.cameraCover}
                />

                <View style={styles.solutionHeader}>
                    <View>
                        <Text style={styles.solutionTitle}>Solution</Text>
                        <Text style={styles.solutionStatus}>
                            {autoScan ? autoStatus : status}
                        </Text>
                    </View>

                    <View style={styles.headerActions}>
                        <Pressable
                            style={[
                                styles.autoButton,
                                autoScan && styles.autoButtonActive,
                            ]}
                            onPress={toggleAutoScan}
                        >
                            <Text style={styles.autoButtonText}>
                                AUTO {autoScan ? 'ON' : 'OFF'}
                            </Text>
                        </Pressable>

                        <Pressable
                            style={styles.copyButtonLarge}
                            onPress={() => Clipboard.setStringAsync(answer)}
                        >
                            <Text style={styles.copyTextLarge}>Copy</Text>
                        </Pressable>
                    </View>
                </View>

                <ScrollView
                    ref={answerScrollRef}
                    style={styles.solutionScroll}
                    contentContainerStyle={styles.solutionContent}
                    showsVerticalScrollIndicator
                >
                    <Text selectable style={styles.solutionText}>
                        {answer}
                    </Text>
                </ScrollView>

                <View style={styles.solutionBottomBar}>
                    <Pressable
                        style={styles.solutionSecondaryButton}
                        onPress={undo}
                    >
                        <Text style={styles.solutionSecondaryText}>
                            Back to Camera
                        </Text>
                    </Pressable>

                    <Pressable
                        style={styles.solutionClearButton}
                        onPress={clear}
                    >
                        <Text style={styles.solutionClearText}>Clear</Text>
                    </Pressable>
                </View>
            </SafeAreaView>
        );
    }

    return (
        <SafeAreaView style={styles.screen}>
            <StatusBar style="light"/>

            <View style={styles.header}>
                <View>
                    <Text style={styles.title}>SnapCode</Text>
                    <Text style={styles.status}>
                        {autoScan ? autoStatus : status}
                    </Text>
                </View>

                <Pressable
                    style={[
                        styles.autoButton,
                        autoScan && styles.autoButtonActive,
                    ]}
                    onPress={toggleAutoScan}
                >
                    <Text style={styles.autoButtonText}>
                        AUTO {autoScan ? 'ON' : 'OFF'}
                    </Text>
                </Pressable>
            </View>

            <View style={styles.cameraFrame}>
                {camera}

                <View style={styles.lensPicker}>
                    {ultraWideLens && (
                        <Pressable
                            onPress={() => setSelectedLens(ultraWideLens)}
                            style={[
                                styles.lensButton,
                                selectedLens === ultraWideLens &&
                                styles.lensButtonActive,
                            ]}
                        >
                            <Text
                                style={[
                                    styles.lensText,
                                    selectedLens === ultraWideLens &&
                                    styles.lensTextActive,
                                ]}
                            >
                                0.5×
                            </Text>
                        </Pressable>
                    )}

                    {wideLens && (
                        <Pressable
                            onPress={() => setSelectedLens(wideLens)}
                            style={[
                                styles.lensButton,
                                selectedLens === wideLens &&
                                styles.lensButtonActive,
                            ]}
                        >
                            <Text
                                style={[
                                    styles.lensText,
                                    selectedLens === wideLens &&
                                    styles.lensTextActive,
                                ]}
                            >
                                1×
                            </Text>
                        </Pressable>
                    )}
                </View>

                <Pressable
                    style={styles.captureButton}
                    onPress={capture}
                    disabled={!cameraReady || busy}
                >
                    <View style={styles.captureInner}/>
                </Pressable>
            </View>

            <View style={styles.queueSection}>
                <View style={styles.queueHeader}>
                    <Text style={styles.queueTitle}>
                        {autoScan ? 'Detected views' : 'Captured photos'}
                    </Text>
                    <Text style={styles.counter}>
                        {photos.length}/{MAX_IMAGES}
                    </Text>
                </View>

                <PhotoStrip
                    photos={photos}
                    onRemove={id =>
                        setPhotos(current =>
                            current.filter(photo => photo.id !== id)
                        )
                    }
                />

                <View style={styles.actionRow}>
                    <Pressable
                        style={styles.secondaryButton}
                        onPress={undo}
                        disabled={photos.length === 0 || busy}
                    >
                        <Text style={styles.secondaryText}>Undo</Text>
                    </Pressable>

                    <Pressable
                        style={styles.secondaryButton}
                        onPress={clear}
                        disabled={photos.length === 0 || busy}
                    >
                        <Text style={styles.secondaryText}>Clear</Text>
                    </Pressable>

                    <Pressable
                        style={[
                            styles.submitButton,
                            (photos.length === 0 || busy) &&
                            styles.disabled,
                        ]}
                        onPress={submit}
                        disabled={photos.length === 0 || busy}
                    >
                        {busy ? (
                            <ActivityIndicator color="white"/>
                        ) : (
                            <Text style={styles.submitText}>
                                Solve ({photos.length})
                            </Text>
                        )}
                    </Pressable>
                </View>
            </View>

            <View style={styles.readyPanel}>
                <Text style={styles.readyTitle}>
                    {autoScan ? 'Automatic detection active' : 'Manual mode'}
                </Text>
                <Text style={styles.readyText}>
                    {autoScan
                        ? 'Keep the programming problem inside the camera view. SnapCode verifies a stable problem, collects changed visible file views, then solves after the screen stays unchanged briefly.'
                        : 'Capture one or more views and tap Solve, or enable Auto to detect new programming problems automatically.'}
                </Text>
            </View>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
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
    header: {
        paddingHorizontal: 16,
        paddingVertical: 10,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
    },
    headerActions: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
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
        maxWidth: 260,
    },
    autoButton: {
        borderWidth: 1,
        borderColor: '#3c4656',
        borderRadius: 12,
        paddingHorizontal: 12,
        paddingVertical: 8,
        backgroundColor: '#161a20',
    },
    autoButtonActive: {
        borderColor: '#3f8cff',
        backgroundColor: '#16325c',
    },
    autoButtonText: {
        color: '#ffffff',
        fontSize: 11,
        fontWeight: '900',
    },
    cameraFrame: {
        height: '48%',
        marginHorizontal: 12,
        borderRadius: 18,
        overflow: 'hidden',
        backgroundColor: '#171a20',
    },
    backgroundCamera: {
        position: 'absolute',
        top: 0,
        right: 0,
        bottom: 0,
        left: 0,
    },
    cameraCover: {
        position: 'absolute',
        top: 0,
        right: 0,
        bottom: 0,
        left: 0,
        backgroundColor: '#0b0d10',
    },
    lensPicker: {
        position: 'absolute',
        top: 12,
        alignSelf: 'center',
        flexDirection: 'row',
        gap: 8,
        padding: 4,
        borderRadius: 18,
        backgroundColor: 'rgba(0,0,0,0.55)',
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
    queueSection: {
        paddingHorizontal: 14,
        paddingTop: 7,
    },
    queueHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    queueTitle: {
        color: '#c7ccd4',
        fontSize: 12,
        fontWeight: '700',
    },
    counter: {
        color: '#8d96a5',
        fontSize: 12,
        fontWeight: '700',
    },
    actionRow: {
        flexDirection: 'row',
        gap: 8,
        alignItems: 'center',
    },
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
    solutionScreen: {
        flex: 1,
        backgroundColor: '#0b0d10',
    },
    solutionHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 16,
        paddingVertical: 12,
        borderBottomWidth: StyleSheet.hairlineWidth,
        borderBottomColor: '#303641',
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
        maxWidth: 220,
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
        paddingHorizontal: 13,
        paddingVertical: 8,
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
        borderTopWidth: StyleSheet.hairlineWidth,
        borderTopColor: '#303641',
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
