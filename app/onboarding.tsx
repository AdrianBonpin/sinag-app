import { router } from "expo-router"
import { useEffect, useState } from "react"
import { Pressable, Switch, Text, View } from "react-native"
import { useSafeAreaInsets } from "react-native-safe-area-context"

import { useColorScheme } from "@/hooks/use-color-scheme"
import { TRANSLATIONS } from "@/src/types/bible"
import { useOnboardingStore } from "@/src/stores/onboardingStore"
import { useSettingsStore } from "@/src/stores/settingsStore"
import { initBibleDatabase } from "@/src/services/bibleDatabase"
import {
  downloadModel,
  downloadDefaultLlamaRnModel,
  getModelStatus,
  formatBytes,
} from '@/src/services/ai/modelManager';
import {
  LLAMA_RN_DEFAULT_SIZE_DISPLAY,
} from '@/src/services/ai/constants';
import { checkOnDeviceAvailability } from '@/src/services/ai/aiKit';
import { getBackendDisplayName, backendRequiresDownload, getActiveBackend } from '@/src/services/ai/onDeviceService';
import type { OnDeviceBackend } from '@/src/services/ai/types';
import { useDownloadStore } from '@/src/stores/downloadStore';

const SCRIPTURE_VERSES = [
    "In the beginning was the Word, and the Word was with God, and the Word was God. He was with God in the beginning.",
    "The Lord is my shepherd, I lack nothing. He makes me lie down in green pastures, he leads me beside quiet waters, he refreshes my soul.",
    "Your word is a lamp for my feet, a light on my path. I have taken an oath and confirmed it, that I will follow your righteous laws.",
    "For God so loved the world that he gave his one and only Son, that whoever believes in him shall not perish but have eternal life.",
    "I can do all this through him who gives me strength. I know what it is to be in need, and I know what it is to have plenty.",
    "Trust in the Lord with all your heart and lean not on your own understanding; in all your ways submit to him, and he will make your paths straight.",
    "And the peace of God, which transcends all understanding, will guard your hearts and your minds in Christ Jesus.",
    "He says, 'Be still, and know that I am God; I will be exalted among the nations, I will be exalted in the earth.'",
    "For I know the plans I have for you, declares the Lord, plans to prosper you and not to harm you, plans to give you hope and a future.",
    "But the fruit of the Spirit is love, joy, peace, forbearance, kindness, goodness, faithfulness, gentleness and self-control.",
    "Love is patient, love is kind. It does not envy, it does not boast, it is not proud. It does not dishonor others, it is not self-seeking.",
    "Rejoice always, pray continually, give thanks in all circumstances; for this is God's will for you in Christ Jesus.",
    "The Lord bless you and keep you; the Lord make his face shine on you and be gracious to you; the Lord turn his face toward you and give you peace.",
    "Come to me, all you who are weary and burdened, and I will give you rest. Take my yoke upon you and learn from me, for I am gentle and humble in heart.",
    "For the wages of sin is death, but the gift of God is eternal life in Christ Jesus our Lord.",
    "Therefore do not worry about tomorrow, for tomorrow will worry about itself. Each day has enough trouble of its own.",
    "But seek first his kingdom and his righteousness, and all these things will be given to you as well.",
    "The Lord is my light and my salvation — whom shall I fear? The Lord is the stronghold of my life — of whom shall I be afraid?",
    "But those who hope in the Lord will renew their strength. They will soar on wings like eagles; they will run and not grow weary.",
    "And we know that in all things God works for the good of those who love him, who have been called according to his purpose.",
    "Blessed are the pure in heart, for they will see God. Blessed are the peacemakers, for they will be called children of God.",
    "Do not be anxious about anything, but in every situation, by prayer and petition, with thanksgiving, present your requests to God.",
    "Because of the Lord's great love we are not consumed, for his compassions never fail. They are new every morning; great is your faithfulness.",
    "For where two or three gather in my name, there am I with them. Then Peter came to Jesus and asked, 'Lord, how many times shall I forgive?'",
    "Jesus answered, 'I am the way and the truth and the life. No one comes to the Father except through me.'",
    "Consider it pure joy, my brothers and sisters, whenever you face trials of many kinds, because you know that the testing of your faith produces perseverance.",
    "The Lord will fight for you; you need only to be still. Then the angel of God, who had been traveling in front of Israel's army, withdrew and went behind them.",
    "But he said to me, 'My grace is sufficient for you, for my power is made perfect in weakness.' Therefore I will boast all the more gladly about my weaknesses.",
    "Whatever you do, work at it with all your heart, as working for the Lord, not for human masters, since you know that you will receive an inheritance from the Lord.",
    "Now faith is confidence in what we hope for and assurance about what we do not see. This is what the ancients were commended for.",
    "For the Spirit God gave us does not make us timid, but gives us power, love and self-discipline. So do not be ashamed of the testimony about our Lord.",
    "Take delight in the Lord, and he will give you the desires of your heart. Commit your way to the Lord; trust in him and he will do this.",
    "For I am convinced that neither death nor life, neither angels nor demons, neither the present nor the future, nor any powers, shall separate us from the love of God.",
    "The joy of the Lord is your strength. Do not grieve, for the joy of the Lord is your strength. Go and enjoy choice food and sweet drinks.",
]

function ScriptureWall({ isDark }: { isDark: boolean }) {
    const textBase = isDark ? "168, 162, 142" : "107, 101, 72"

    return (
        <View
            pointerEvents='none'
            style={{ flex: 1 }}
        >
            {/* Tilted text layer — rotation + isometric tilt */}
            <View
                style={{
                    position: "absolute",
                    top: -60,
                    left: "-20%",
                    right: "-20%",
                    bottom: -60,
                    justifyContent: "center",
                    transform: [
                        { perspective: 900 },
                        { rotateY: "15deg" },
                        { rotateX: "25deg" },
                    ],
                }}
            >
                {SCRIPTURE_VERSES.map((verse, i) => {
                    const progress = i / SCRIPTURE_VERSES.length
                    const fontSize = 14 + progress * 22 // 14px -> 36px
                    const alpha = 0.5 - progress * 0.4 // 0.5 -> 0.10
                    const lineHeight = fontSize * 1.45

                    return (
                        <Text
                            key={i}
                            numberOfLines={1}
                            style={{
                                color: `rgba(${textBase}, ${alpha})`,
                                fontSize,
                                lineHeight,
                                fontFamily: "Ovo",
                                textAlign: "center",
                                marginVertical: 3,
                                width: "100%",
                            }}
                        >
                            {verse}
                        </Text>
                    )
                })}
            </View>
        </View>
    )
}

export default function OnboardingScreen() {
    const colorScheme = useColorScheme() ?? "light"
    const isDark = colorScheme === "dark"
    const insets = useSafeAreaInsets()

    const [selectedTranslation, setSelectedTranslation] = useState<string>("WEB")
    const [aiEnabled, setAiEnabled] = useState(false)
    const [backendLabel, setBackendLabel] = useState<string>('');
    const [needsDownload, setNeedsDownload] = useState(false);
    const [backendType, setBackendType] = useState<OnDeviceBackend['type'] | null>(null);
    const [isCheckingBackend, setIsCheckingBackend] = useState(true);

    const downloadPhase = useDownloadStore((s) => s.phase);
    const downloadBytesWritten = useDownloadStore((s) => s.bytesWritten);
    const downloadTotalBytes = useDownloadStore((s) => s.totalBytes);
    const downloadFraction = useDownloadStore((s) => s.fraction);
    const downloadSpeed = useDownloadStore((s) => s.bytesPerSecond);
    const downloadEta = useDownloadStore((s) => s.estimatedSecondsRemaining);
    const downloadErrorObj = useDownloadStore((s) => s.error);
    const downloadResumed = useDownloadStore((s) => s.resumedFromBytes);

    // Derived local state (keeps backward compat with isDownloading checks)
    const isDownloading = downloadPhase === 'downloading' || downloadPhase === 'connecting' || downloadPhase === 'checking-space' || downloadPhase === 'verifying';
    const downloadError = downloadErrorObj?.message ?? null;

    const setOnboardingCompleted = useOnboardingStore((s) => s.setCompleted)
    const setOnboardingTranslation = useOnboardingStore((s) => s.setSelectedTranslation)
    const setOnboardingAi = useOnboardingStore((s) => s.setAiEnabled)
    const setSettingsTranslation = useSettingsStore((s) => s.setTranslation)
    const setSettingsAi = useSettingsStore((s) => s.setAIEnabled)
    const setSettingsOnboardingCompleted = useSettingsStore((s) => s.setOnboardingCompleted)
    const setAIModelDownloaded = useSettingsStore((s) => s.setAIModelDownloaded)

    useEffect(() => {
      const check = async () => {
        try {
          await checkOnDeviceAvailability();
          const activeBackend = await getActiveBackend();
          setBackendType(activeBackend.type);

          if (activeBackend.type === 'expo-ai-kit-gemma') {
            const status = await getModelStatus();
            if (status === 'ready') {
              setAIModelDownloaded(true);
            }
          } else if (activeBackend.type === 'llama-rn') {
            const { isLlamaRnModelReady } = require('@/src/services/ai/llamaRnService');
            const ready = await isLlamaRnModelReady('qwen3.5-0.8b');
            if (ready) {
              setAIModelDownloaded(true);
            }
          } else if (activeBackend.type === 'apple-fm') {
            setAIModelDownloaded(true);
          }
        } catch {
          // Silently ignore — will retry on download attempt
        }
      };
      check();
    }, [setAIModelDownloaded]);

    useEffect(() => {
      const checkBackend = async () => {
        setIsCheckingBackend(true);
        try {
          const activeBackend = await getActiveBackend();
          setBackendType(activeBackend.type);
          const label = await getBackendDisplayName();
          setBackendLabel(label);
          const requiresDownload = await backendRequiresDownload();
          setNeedsDownload(requiresDownload);
        } catch {
          // Silently ignore — will retry on download attempt
        } finally {
          setIsCheckingBackend(false);
        }
      };

      checkBackend();
    }, []);

    const trackColorFalse = isDark ? "#2A2A22" : "#E8E6D8"
    const trackColorTrue = isDark ? "#D4A017" : "#FFDE63"

    const handleGo = async (skipDownload = false) => {
        // If AI is enabled and model needs downloading, start it.
        // Re-detect the backend at download time to avoid relying on stale
        // component state (backendType / needsDownload can be null / false
        // if the async useEffect hasn't resolved yet).
        const alreadyReady = downloadPhase === 'ready';

        if (aiEnabled && !skipDownload && !isDownloading && !alreadyReady) {
            try {
                // Re-check whether a download is actually needed, since the
                // component-level needsDownload may be stale.
                const currentNeedsDownload = await backendRequiresDownload();
                if (currentNeedsDownload) {
                    // Re-detect which backend is active so we call the right
                    // download function (Gemma vs Qwen).
                    const currentBackend = await getActiveBackend();
                    if (currentBackend.type === 'llama-rn') {
                        // Await FULL download completion (not just initiation)
                        await downloadDefaultLlamaRnModel();
                    } else if (currentBackend.type === 'expo-ai-kit-gemma') {
                        await downloadModel();
                    } else {
                        // No downloadable backend (apple-fm or none) — skip
                    }
                    setAIModelDownloaded(true);
                }
                // Download succeeded or not needed — fall through to navigate
            } catch {
                // Download failed — error is tracked in downloadStore.
                // Stay on onboarding screen so the user sees the error.
                return;
            }
        }

        // Proceed to the app
        setOnboardingTranslation(selectedTranslation)
        setSettingsTranslation(selectedTranslation)
        setOnboardingAi(aiEnabled)
        setSettingsAi(aiEnabled)
        setOnboardingCompleted(true)
        setSettingsOnboardingCompleted(true)

        // Reinitialize Bible database with the selected translation
        try {
            await initBibleDatabase(selectedTranslation)
        } catch (e) {
            console.error('Failed to init Bible DB from onboarding:', e)
        }

        router.replace('/(tabs)/home' as any)
    }

    const ctaText = !aiEnabled
      ? "Let's Go"
      : isCheckingBackend
        ? 'Checking…'
        : !needsDownload
          ? "Let's Go"
          : isDownloading
            ? 'Downloading…'
            : downloadPhase === 'ready'
              ? "Let's Go"
              : downloadError
                ? 'Start Anyway'
                : 'Download & Start';

    return (
        <View
            className='flex-1 bg-bg'
            style={{ paddingTop: insets.top }}
        >
            {/* –– Scripture Text Wall (contained in top section) –––––– */}
            <View className='relative overflow-hidden flex-1'>
                <ScriptureWall isDark={isDark} />
                <View className='absolute w-full bottom-0 h-20 bg-linear-to-b from-bg/0 to-bg to-80%' />
            </View>

            {/* –– Content Area –––––––––––––––––––––––––––––––––––––– */}
            <View className='px-8 pb-6 gap-3'>
                {/* Title + Subtitle */}
                <View className='items-center'>
                    <Text className='text-[40px] text-text-primary font-serif text-center leading-[1.15]'>
                        Welcome to{"\n"}Sinag
                    </Text>

                    <Text className='text-base text-text-secondary font-sans text-center leading-[1.6] mt-4 max-w-80'>
                        A calm, focused space for reading Scripture. Find any
                        verse in seconds, track your journey, and let light
                        break through.
                    </Text>
                </View>

                {/* –– Controls ––––––––––––––––––––––––––––––––––––––– */}
                <View className='gap-4 items-center w-full'>
                    {/* Translation Selector */}
                    <View className='w-full py-3 px-4 rounded-2xl bg-surface border border-border'>
                        <Text className='text-base text-text-primary font-sans font-semibold mb-3'>
                            Translation
                        </Text>
                        <View className='flex-row gap-3'>
                            {TRANSLATIONS.map((t) => {
                                const isSelected = selectedTranslation === t.id
                                return (
                                    <Pressable
                                        key={t.id}
                                        className={`flex-1 py-3 rounded-xl items-center justify-center border ${
                                            isSelected
                                                ? "bg-text-primary border-text-primary"
                                                : "bg-bg border-border"
                                        }`}
                                        onPress={() => setSelectedTranslation(t.id)}
                                    >
                                        <Text
                                            className={`text-sm font-sans font-semibold ${
                                                isSelected
                                                    ? "text-bg"
                                                    : "text-text-primary"
                                            }`}
                                        >
                                            {t.name}
                                        </Text>
                                        <Text
                                            className={`text-xs font-sans mt-0.5 ${
                                                isSelected
                                                    ? "text-bg/70"
                                                    : "text-text-secondary"
                                            }`}
                                        >
                                            {t.fullName}
                                        </Text>
                                    </Pressable>
                                )
                            })}
                        </View>
                    </View>

                    {/* More translations hint */}
                    <Text className='text-xs text-text-secondary font-sans text-center mt-1'>
                        More translations available in Settings after you get started
                    </Text>

                    {/* AI Toggle Row */}
                    <View className='flex-row items-center justify-between w-full py-3 px-4 rounded-2xl bg-surface border border-border'>
                        <View className='flex-1 gap-0.5'>
                            <Text className='text-base text-text-primary font-sans font-semibold'>
                                AI Companion
                            </Text>
                            <Text className='text-xs text-text-secondary font-sans'>
                              {backendLabel}
                              {needsDownload ? ` • ${LLAMA_RN_DEFAULT_SIZE_DISPLAY}` : ''}
                            </Text>
                        </View>
                        <Switch
                            value={aiEnabled}
                            onValueChange={setAiEnabled}
                            trackColor={{
                                false: trackColorFalse,
                                true: trackColorTrue,
                            }}
                            thumbColor={
                                aiEnabled
                                    ? isDark
                                        ? "#F6F4E9"
                                        : "#171409"
                                    : isDark
                                      ? "#A8A28E"
                                      : "#6B6548"
                            }
                        />
                    </View>

                    {/* Download Progress */}
                    {aiEnabled && needsDownload && isDownloading && (
                      <View className='w-full py-3 px-4 rounded-2xl bg-surface border border-border'>
                        {/* Phase label */}
                        <Text className='text-sm font-sans font-semibold text-text-secondary mb-2'>
                          {downloadPhase === 'checking-space' ? 'Checking storage…'
                            : downloadPhase === 'connecting' ? 'Contacting server…'
                            : downloadPhase === 'verifying' ? 'Verifying download…'
                            : downloadResumed > 0 ? 'Resuming download…'
                            : 'Downloading Model'}
                        </Text>

                        <View className='h-2 bg-bg rounded-full overflow-hidden'>
                          <View
                            className='h-full bg-primary rounded-full'
                            style={{ width: `${(downloadFraction || 0) * 100}%` }}
                          />
                        </View>

                        <View className='flex-row justify-between mt-1.5'>
                          <Text className='text-xs text-text-secondary font-sans'>
                            {downloadBytesWritten > 0 ? `${formatBytes(downloadBytesWritten)} / ${formatBytes(downloadTotalBytes || 2764000000)}` : ''}
                          </Text>
                          {downloadSpeed > 0 && (
                            <Text className='text-xs text-text-secondary font-sans'>
                              {formatBytes(downloadSpeed)}/s
                              {downloadEta !== null ? ` · ~${Math.floor(downloadEta / 60)}m` : ''}
                            </Text>
                          )}
                        </View>

                        {/* Resumed indicator */}
                        {downloadResumed > 0 && (
                          <Text className="text-xs text-text-secondary font-sans mt-0.5 italic">
                            Resumed from {Math.round((downloadResumed / (downloadTotalBytes || 1)) * 100)}%
                          </Text>
                        )}
                      </View>
                    )}

                    {/* Download Error */}
                    {aiEnabled && needsDownload && downloadError && !isDownloading && (
                      <View
                        className='w-full py-3 px-4 rounded-2xl border border-border'
                        style={{ backgroundColor: isDark ? 'rgba(239, 68, 68, 0.1)' : '#FEF2F2' }}
                      >
                        <Text
                          className='text-sm font-sans'
                          style={{ color: isDark ? '#ef5350' : '#dc2626' }}
                        >
                          {downloadErrorObj?.code === 'verification-failed'
                            ? 'Download verification failed'
                            : downloadError}
                        </Text>
                        <Text className='text-xs text-text-secondary font-sans mt-1'>
                          You can continue and download the model later from Settings.
                        </Text>
                        {downloadErrorObj?.canRetry && (
                          <Pressable
                            onPress={() => {
                              useDownloadStore.getState().reset();
                              handleGo(false);
                            }}
                            className='mt-2 py-2 rounded-lg bg-primary/20 items-center active:opacity-80'
                          >
                            <Text className='text-xs font-sans font-semibold text-text-primary'>Retry Download</Text>
                          </Pressable>
                        )}
                      </View>
                    )}

                    {/* Description */}
                    <Text className='text-sm text-text-secondary font-sans leading-[1.6] text-center w-full'>
                        Explain verses, discover cross-references, and ask
                        questions — all offline on your device.
                    </Text>

                    {/* CTA */}
                    <Pressable
                        className={`w-full py-4 rounded-full bg-text-primary items-center justify-center ${
                          isDownloading || isCheckingBackend ? 'opacity-50' : 'active:opacity-85'
                        }`}
                        onPress={() => handleGo(downloadError ? true : false)}
                        disabled={isDownloading || isCheckingBackend}
                    >
                        <Text className='text-lg text-bg font-sans font-semibold'>
                            {isCheckingBackend ? 'Checking…' : ctaText}
                        </Text>
                    </Pressable>
                </View>
            </View>
        </View>
    )
}
