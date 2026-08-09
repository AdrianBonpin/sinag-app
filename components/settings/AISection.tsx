import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Pressable,
  Switch,
  Text,
  TextInput,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";

import { useColorScheme } from "@/hooks/use-color-scheme";
import { useSettingsStore } from "@/src/stores/settingsStore";
import {
  downloadModel,
  deleteModel,
  getModelStatus,
  formatBytes,
} from "@/src/services/ai/modelManager";
import { testCloudAIConnection } from "@/src/services/ai/cloudAI";
import {
  getActiveBackend,
  getBackendDisplayName,
  backendRequiresDownload,
  isOnDeviceAvailable,
  getBackendCapabilities,
  clearActiveBackend,
} from "@/src/services/ai/onDeviceService";
import { resetBackendCache } from "@/src/services/ai/aiKit";
import {
  isLlamaRnModelReady,
  getLlamaRnModelPath,
} from "@/src/services/ai/llamaRnService";
import {
  downloadDefaultLlamaRnModel,
  deleteLlamaRnModel,
} from "@/src/services/ai/modelManager";
import { useDownloadStore } from '@/src/stores/downloadStore';
import { PROVIDER_PRESETS } from "@/src/services/ai/types";
import type { OnDeviceBackend, OnDeviceModelStatus } from "@/src/services/ai/types";
import type { CloudAIProvider } from "@/src/types/settings";

const PROVIDER_OPTIONS: { id: CloudAIProvider; label: string }[] = [
  { id: "openai", label: "OpenAI" },
  { id: "ollama", label: "Ollama" },
  { id: "custom", label: "Custom" },
];

type OnDeviceBackendPreference = 'auto' | 'apple-fm' | 'llama-rn';

function OnDevicePanel() {
  const colorScheme = useColorScheme() ?? 'light';
  const isDark = colorScheme === 'dark';

  const preferredBackend = useSettingsStore((s) => s.ai.preferredOnDeviceBackend ?? 'auto');
  const setPreferredOnDeviceBackend = useSettingsStore((s) => s.setPreferredOnDeviceBackend);

  const [backend, setBackend] = useState<OnDeviceBackend | null>(null);
  const [backendLabel, setBackendLabel] = useState<string>('');
  const [needsDownload, setNeedsDownload] = useState(false);
  const [modelStatus, setModelStatus] = useState<OnDeviceModelStatus>('not-downloaded');
  const [isAvailable, setIsAvailable] = useState(true);

  const downloadPhase = useDownloadStore((s) => s.phase);
  const downloadBytesWritten = useDownloadStore((s) => s.bytesWritten);
  const downloadTotalBytes = useDownloadStore((s) => s.totalBytes);
  const downloadFraction = useDownloadStore((s) => s.fraction);
  const downloadSpeed = useDownloadStore((s) => s.bytesPerSecond);
  const downloadEta = useDownloadStore((s) => s.estimatedSecondsRemaining);
  const downloadErrorObj = useDownloadStore((s) => s.error);
  const downloadResumed = useDownloadStore((s) => s.resumedFromBytes);
  const downloadActiveBackend = useDownloadStore((s) => s.activeBackend);

  // Derived: is a download currently active?
  const isDownloading = downloadPhase === 'downloading' || downloadPhase === 'connecting' || downloadPhase === 'checking-space' || downloadPhase === 'verifying';

  // Capability flags for the backend selector
  const [appleFMAvailable, setAppleFMAvailable] = useState(false);
  const [llamaRnAvailable, setLlamaRnAvailable] = useState(false);
  const [autoBackendLabel, setAutoBackendLabel] = useState<string>('');

  useEffect(() => {
    const check = async () => {
      const activeBackend = await getActiveBackend();
      setBackend(activeBackend);

      const label = await getBackendDisplayName();
      setBackendLabel(label);

      const requiresDownload = await backendRequiresDownload();
      setNeedsDownload(requiresDownload);

      const available = await isOnDeviceAvailable();
      setIsAvailable(available);

      // Unified capability check — single detection run
      const caps = await getBackendCapabilities();
      setAppleFMAvailable(caps.appleFMAvailable);
      setLlamaRnAvailable(caps.llamaRnAvailable);

      // What would "Auto" pick?
      const autoLabels: Record<string, string> = {
        'apple-fm': 'Apple On-Device LLM',
        'expo-ai-kit-gemma': 'Gemma 4 E2B',
        'llama-rn': 'Qwen3.5 0.8B',
        'none': 'Not available',
      };
      setAutoBackendLabel(autoLabels[caps.autoDetected] ?? 'Not available');

      // Check download status for portable backends
      if (activeBackend.type === 'expo-ai-kit-gemma') {
        const status = await getModelStatus();
        setModelStatus(status);
      } else if (activeBackend.type === 'llama-rn') {
        const ready = await isLlamaRnModelReady('qwen3.5-0.8b');
        setModelStatus(ready ? 'ready' : 'not-downloaded');
      } else if (activeBackend.type === 'apple-fm') {
        setModelStatus('ready');
      } else {
        // Backend detection returned 'none' — check if Qwen nevertheless exists on disk.
        // This can happen if the model was previously downloaded.
        const ready = await isLlamaRnModelReady('qwen3.5-0.8b');
        setModelStatus(ready ? 'ready' : 'not-downloaded');
      }
    };
    check();
  }, [preferredBackend]);

  const handlePreferredBackendChange = async (newPreference: OnDeviceBackendPreference) => {
    setPreferredOnDeviceBackend(newPreference);
    // Clear cached backend so it re-detects with the new preference
    clearActiveBackend();
  };

  const handleDownload = async () => {
    // Reset store and start fresh
    useDownloadStore.getState().reset();
    setModelStatus('downloading');
    try {
      if (backend?.type === 'expo-ai-kit-gemma') {
        await downloadModel();
      } else {
        await downloadDefaultLlamaRnModel();
      }
      setModelStatus('ready');
    } catch (e) {
      // Download failed or cancelled — reset model status so the
      // Download button reappears. The error is shown via downloadErrorObj in the store.
      setModelStatus('not-downloaded');
    }
  };

  const handleDelete = async () => {
    Alert.alert(
      'Delete Model',
      `This will remove the downloaded ${backendLabel} model. You can download it again later.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            if (backend?.type === 'expo-ai-kit-gemma') {
              await deleteModel();
            } else {
              await deleteLlamaRnModel('qwen3.5-0.8b');
            }
            setModelStatus('not-downloaded');
            useDownloadStore.getState().reset();
          },
        },
      ]
    );
  };

  return (
    <View>
      {/* Backend Selector */}
      <View className="px-4 py-3 border-b border-border">
        <Text className="text-sm font-sans font-semibold text-text-secondary mb-2">
          On-Device Backend
        </Text>
        <View className="gap-2">
          {/* Auto option — always available */}
          <Pressable
            onPress={() => handlePreferredBackendChange('auto')}
            className={`flex-row items-center px-3 py-2.5 rounded-xl border active:opacity-80 ${
              preferredBackend === 'auto'
                ? 'bg-primary/15 border-primary'
                : 'bg-bg border-border'
            }`}
          >
            <View className="flex-1">
              <Text className={`text-sm font-sans font-medium ${
                preferredBackend === 'auto' ? 'text-text-primary' : 'text-text-secondary'
              }`}>
                Auto (recommended)
              </Text>
              <Text className="text-xs text-text-secondary font-sans mt-0.5">
                Uses the best backend for your device ({autoBackendLabel})
              </Text>
            </View>
          </Pressable>

          {/* Apple FM option — only available if Apple Intelligence is supported */}
          <Pressable
            onPress={() => appleFMAvailable && handlePreferredBackendChange('apple-fm')}
            className={`flex-row items-center px-3 py-2.5 rounded-xl border active:opacity-80 ${
              preferredBackend === 'apple-fm'
                ? 'bg-primary/15 border-primary'
                : 'bg-bg border-border'
            } ${!appleFMAvailable ? 'opacity-50' : ''}`}
            disabled={!appleFMAvailable}
          >
            <View className="flex-1">
              <Text className={`text-sm font-sans font-medium ${
                preferredBackend === 'apple-fm' ? 'text-text-primary' : 'text-text-secondary'
              }`}>
                Apple On-Device LLM
              </Text>
              <Text className="text-xs text-text-secondary font-sans mt-0.5">
                {appleFMAvailable
                  ? 'Built into iOS — no download needed'
                  : 'Not available on this device'}
              </Text>
            </View>
          </Pressable>

          {/* Qwen option — backed by llama.rn */}
          <Pressable
            onPress={() => llamaRnAvailable && handlePreferredBackendChange('llama-rn')}
            className={`flex-row items-center px-3 py-2.5 rounded-xl border active:opacity-80 ${
              preferredBackend === 'llama-rn'
                ? 'bg-primary/15 border-primary'
                : 'bg-bg border-border'
            } ${!llamaRnAvailable ? 'opacity-50' : ''}`}
            disabled={!llamaRnAvailable}
          >
            <View className="flex-1">
              <Text className={`text-sm font-sans font-medium ${
                preferredBackend === 'llama-rn' ? 'text-text-primary' : 'text-text-secondary'
              }`}>
                Qwen3.5 0.8B
              </Text>
              <Text className="text-xs text-text-secondary font-sans mt-0.5">
                {llamaRnAvailable ? '~500 MB download required' : 'Not available on this device'}
              </Text>
            </View>
          </Pressable>
        </View>
      </View>

      {/* Model info row */}
      <View className="flex-row items-center px-4 py-3.5 border-b border-border">
        <View className="w-9 h-9 rounded-xl items-center justify-center mr-3 bg-bg">
          <Ionicons name="cube-outline" size={18} color={isDark ? '#A8A28E' : '#6B6548'} />
        </View>
        <View className="flex-1">
          <Text className="text-base font-sans font-semibold text-text-primary">
            {backendLabel}
          </Text>
          <Text className="text-sm text-text-secondary font-sans mt-0.5">
            {backend?.type === 'apple-fm'
              ? 'Built into iOS — always available'
              : backend?.type === 'llama-rn'
              ? `~500 MB • ${modelStatus === 'ready' ? 'Downloaded' : modelStatus === 'downloading' ? 'Downloading…' : 'Not downloaded'}`
              : backend?.type === 'expo-ai-kit-gemma'
              ? (modelStatus === 'ready' ? 'Downloaded' : modelStatus === 'downloading' ? 'Downloading…' : 'Not downloaded')
              : backend?.type === 'none'
              ? 'Not available on this device'
              : ''}
          </Text>
        </View>
      </View>

      {/* Download progress */}
      {needsDownload && isDownloading && downloadPhase !== 'verifying' && (
        <View className="px-4 py-3 border-b border-border">
          {/* Phase label */}
          {downloadPhase === 'checking-space' && (
            <Text className="text-xs text-text-secondary font-sans mb-2">Checking available storage…</Text>
          )}
          {downloadPhase === 'connecting' && (
            <Text className="text-xs text-text-secondary font-sans mb-2">Contacting download server…</Text>
          )}

          {/* Progress bar */}
          <View className="h-2 bg-bg rounded-full overflow-hidden">
            <View
              className="h-full bg-primary rounded-full"
              style={{ width: `${Math.round(downloadFraction * 100)}%` }}
            />
          </View>

          {/* Stats row */}
          <View className="flex-row justify-between mt-1.5">
            <Text className="text-xs text-text-secondary font-sans">
              {Math.round(downloadFraction * 100)}%
            </Text>
            {downloadActiveBackend === 'qwen' && downloadBytesWritten > 0 && downloadTotalBytes > 0 && (
              <Text className="text-xs text-text-secondary font-sans">
                {formatBytes(downloadBytesWritten)} / {formatBytes(downloadTotalBytes)}
              </Text>
            )}
          </View>

          {/* Speed & ETA */}
          {downloadSpeed > 0 && downloadPhase === 'downloading' && (
            <View className="flex-row justify-between mt-0.5">
              <Text className="text-xs text-text-secondary font-sans">
                {formatBytes(downloadSpeed)}/s
              </Text>
              {downloadEta !== null && (
                <Text className="text-xs text-text-secondary font-sans">
                  ~{Math.floor(downloadEta / 60)}m {downloadEta % 60}s left
                </Text>
              )}
            </View>
          )}

          {/* Resume indicator */}
          {downloadResumed > 0 && (
            <Text className="text-xs text-text-secondary font-sans mt-0.5 italic">
              Resumed from {Math.round((downloadResumed / (downloadTotalBytes || 1)) * 100)}%
            </Text>
          )}
        </View>
      )}

      {/* Verifying phase */}
      {needsDownload && downloadPhase === 'verifying' && (
        <View className="px-4 py-3 border-b border-border">
          <View className="flex-row items-center gap-3">
            <ActivityIndicator size="small" color={isDark ? '#D4A017' : '#8A7000'} />
            <Text className="text-sm text-text-secondary font-sans">
              Verifying download integrity…
            </Text>
          </View>
        </View>
      )}

      {/* Download error — store-aware */}
      {(downloadErrorObj) && (
        <View className="px-4 py-3 border-b border-border" style={{ backgroundColor: isDark ? 'rgba(239,83,80,0.1)' : '#FFEBEE' }}>
          <Text className="text-sm font-sans font-semibold" style={{ color: isDark ? '#EF5350' : '#C62828' }}>
            {downloadErrorObj?.code === 'no-space' ? 'Not enough storage'
              : downloadErrorObj?.code === 'no-connection' ? 'Cannot reach server'
              : downloadErrorObj?.code === 'interrupted' ? 'Download interrupted'
              : downloadErrorObj?.code === 'verification-failed' ? 'Download corrupted'
              : downloadErrorObj?.code === 'server-error' ? 'Server unavailable'
              : 'Download failed'}
          </Text>
          <Text className="text-xs text-text-secondary font-sans mt-0.5">
            {downloadErrorObj?.message}
          </Text>
          {/* Action buttons */}
          <View className="flex-row gap-2 mt-2">
            {(downloadErrorObj?.canRetry ?? true) && (
              <Pressable
                onPress={handleDownload}
                className="flex-1 items-center py-2 rounded-lg bg-primary/20 active:opacity-80"
              >
                <Text className="text-xs font-sans font-semibold text-text-primary">
                  {downloadErrorObj?.canResume ? 'Resume' : 'Retry'}
                </Text>
              </Pressable>
            )}
            {(downloadErrorObj?.code === 'no-connection' || downloadErrorObj?.code === 'server-error' || downloadErrorObj?.code === 'interrupted') && (
              <Pressable
                onPress={() => {
                  useDownloadStore.getState().reset();
                }}
                className="flex-1 items-center py-2 rounded-lg border border-border active:opacity-80"
              >
                <Text className="text-xs font-sans font-semibold text-text-secondary">
                  {downloadErrorObj?.canResume ? 'Start Over' : 'Download Later'}
                </Text>
              </Pressable>
            )}
          </View>
        </View>
      )}

      {/* Download / Delete buttons */}
      {needsDownload && (
        <View className="flex-row gap-3 px-4 py-3 border-b border-border">
          {modelStatus !== 'ready' && (
            <Pressable
              onPress={handleDownload}
              disabled={isDownloading}
              className="flex-1 flex-row items-center justify-center py-2.5 rounded-xl bg-primary active:opacity-80"
            >
              {isDownloading ? (
                <ActivityIndicator size="small" color="#F6F4E9" />
              ) : (
                <Text className="text-sm font-sans font-semibold text-text-primary">
                  Download Model
                </Text>
              )}
            </Pressable>
          )}
          {modelStatus === 'ready' && (
            <Pressable
              onPress={handleDelete}
              className="flex-1 flex-row items-center justify-center py-2.5 rounded-xl border border-border bg-bg active:opacity-80"
            >
              <Text className="text-sm font-sans font-semibold" style={{ color: isDark ? '#EF5350' : '#C62828' }}>
                Delete Model
              </Text>
            </Pressable>
          )}
        </View>
      )}

      {/* Inference availability notice */}
      {!isAvailable && (
        <View className="px-4 py-3 border-b border-border" style={{ backgroundColor: isDark ? 'rgba(212,160,23,0.1)' : '#FFF8E1' }}>
          <Text className="text-sm font-sans font-semibold" style={{ color: isDark ? '#D4A017' : '#8A7000' }}>
            On-device AI not available
          </Text>
          <Text className="text-xs text-text-secondary font-sans mt-0.5">
            This device does not support on-device AI. Use Cloud AI instead.
          </Text>
        </View>
      )}

      {/* Privacy info */}
      <View className="px-4 py-3" style={{ backgroundColor: isDark ? 'rgba(15,15,11,0.5)' : 'rgba(251,251,246,0.5)' }}>
        <Text className="text-xs text-text-secondary font-sans leading-relaxed">
          On-device AI keeps your conversations private. No data leaves your device.
        </Text>
      </View>
    </View>
  );
}

function CloudPanel() {
  const colorScheme = useColorScheme() ?? "light";
  const isDark = colorScheme === "dark";

  const ai = useSettingsStore((s) => s.ai);
  const setCloudAIConfig = useSettingsStore((s) => s.setCloudAIConfig);

  const currentConfig: {
    provider: CloudAIProvider;
    apiKey?: string;
    baseUrl?: string;
    model?: string;
  } = ai.cloudAI ?? { ...PROVIDER_PRESETS.openai, apiKey: undefined };

  const [provider, setProvider] = useState<CloudAIProvider>(currentConfig.provider);
  const [apiKey, setApiKey] = useState(currentConfig.apiKey ?? "");
  const [baseUrl, setBaseUrl] = useState(currentConfig.baseUrl ?? "");
  const [model, setModel] = useState(currentConfig.model ?? "");
  const [isTesting, setIsTesting] = useState(false);
  const [testResult, setTestResult] = useState<"success" | "error" | null>(null);

  const inputTextColor = isDark ? "#f6f4e9" : "#171409";
  const inputBg = isDark ? "#0f0f0b" : "#fbfbf6";
  const inputBorder = isDark ? "#2a2a22" : "#e8e6d8";
  const placeholderColor = isDark ? "#6b6548" : "#a8a28e";

  const needsApiKey = true; // All providers may need an API key (Ollama: optional for auth proxies)

  const handleProviderChange = (newProvider: CloudAIProvider) => {
    setProvider(newProvider);
    const preset = PROVIDER_PRESETS[newProvider];
    setBaseUrl(preset.baseUrl ?? "");
    setModel(preset.model ?? "");
    setTestResult(null);
  };

  const handleSave = () => {
    const trimmedKey = apiKey.trim();
    const trimmedUrl = baseUrl.trim();
    const trimmedModel = model.trim();
    setCloudAIConfig({
      provider,
      apiKey: trimmedKey ? trimmedKey : undefined,
      baseUrl: trimmedUrl || undefined,
      model: trimmedModel || undefined,
    });
    Alert.alert("Saved", "Cloud AI configuration saved.");
  };

  const handleTestConnection = async () => {
    setIsTesting(true);
    setTestResult(null);
    try {
      const config = {
        provider,
        apiKey: needsApiKey ? apiKey : undefined,
        baseUrl: baseUrl || undefined,
        model: model || undefined,
      };
      await testCloudAIConnection(config);
      setTestResult("success");
    } catch {
      setTestResult("error");
    } finally {
      setIsTesting(false);
    }
  };

  return (
    <View>
      {/* Provider selector */}
      <View className="px-4 py-3 border-b border-border">
        <Text className="text-sm font-sans font-semibold text-text-secondary mb-2">
          Provider
        </Text>
        <View className="flex-row flex-wrap gap-2">
          {PROVIDER_OPTIONS.map((opt) => {
            const isSelected = provider === opt.id;
            return (
              <Pressable
                key={opt.id}
                onPress={() => handleProviderChange(opt.id)}
                className={`px-3 py-1.5 rounded-xl border active:opacity-80 ${
                  isSelected
                    ? "bg-primary/15 border-primary"
                    : "bg-bg border-border"
                }`}
              >
                <Text
                  className={`text-sm font-sans font-medium ${
                    isSelected ? "text-text-primary" : "text-text-secondary"
                  }`}
                >
                  {opt.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      {/* API Key */}
      <View className="px-4 py-3 border-b border-border">
        <Text className="text-sm font-sans font-semibold text-text-secondary mb-2">
          API Key{provider === "ollama" ? " (optional)" : ""}
        </Text>
        <TextInput
          value={apiKey}
          onChangeText={setApiKey}
          placeholder="Enter your API key"
          placeholderTextColor={placeholderColor}
          secureTextEntry
          autoCapitalize="none"
          autoCorrect={false}
          className="px-3 py-2.5 rounded-xl border text-base font-sans"
          style={{
            backgroundColor: inputBg,
            borderColor: inputBorder,
            color: inputTextColor,
          }}
        />
      </View>

      {/* Base URL */}
      <View className="px-4 py-3 border-b border-border">
        <Text className="text-sm font-sans font-semibold text-text-secondary mb-2">
          Base URL
        </Text>
        <TextInput
          value={baseUrl}
          onChangeText={setBaseUrl}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="url"
          placeholder={
            provider === "ollama"
              ? "http://localhost:11434"
              : provider === "custom"
                ? "https://your-provider.com/v1"
                : "https://api..."
          }
          placeholderTextColor={placeholderColor}
          className="px-3 py-2.5 rounded-xl border text-base font-sans"
          style={{
            backgroundColor: inputBg,
            borderColor: inputBorder,
            color: inputTextColor,
          }}
        />
      </View>

      {/* Model */}
      <View className="px-4 py-3 border-b border-border">
        <Text className="text-sm font-sans font-semibold text-text-secondary mb-2">
          Model
        </Text>
        <TextInput
          autoCapitalize="none"
          autoCorrect={false}
          value={model}
          onChangeText={setModel}
          placeholder={
            provider === "custom"
              ? "Enter model name"
              : "e.g. gpt-4o-mini"
          }
          placeholderTextColor={placeholderColor}
          className="px-3 py-2.5 rounded-xl border text-base font-sans"
          style={{
            backgroundColor: inputBg,
            borderColor: inputBorder,
            color: inputTextColor,
          }}
        />
      </View>

      {/* Test result */}
      {testResult === "success" && (
        <View
          className="px-4 py-2 border-b border-border"
          style={{ backgroundColor: "rgba(76, 175, 80, 0.05)" }}
        >
          <Text className="text-sm font-sans" style={{ color: isDark ? "#81c784" : "#2e7d32" }}>
            Connection successful
          </Text>
        </View>
      )}
      {testResult === "error" && (
        <View
          className="px-4 py-2 border-b border-border"
          style={{ backgroundColor: "rgba(239, 83, 80, 0.05)" }}
        >
          <Text className="text-sm font-sans" style={{ color: isDark ? "#ef5350" : "#c62828" }}>
            Connection failed
          </Text>
        </View>
      )}

      {/* Buttons */}
      <View className="flex-row gap-3 px-4 py-3">
        <Pressable
          onPress={handleTestConnection}
          disabled={isTesting}
          className="flex-1 flex-row items-center justify-center py-2.5 rounded-xl border border-border bg-bg active:opacity-80"
        >
          {isTesting ? (
            <ActivityIndicator size="small" color={isDark ? "#D4A017" : "#8A7000"} />
          ) : (
            <Text className="text-sm font-sans font-semibold text-text-primary">
              Test Connection
            </Text>
          )}
        </Pressable>

        <Pressable
          onPress={handleSave}
          className="flex-1 flex-row items-center justify-center py-2.5 rounded-xl bg-primary active:opacity-80"
        >
          <Text className="text-sm font-sans font-semibold text-text-primary">
            Save
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

export function AISection() {
  const colorScheme = useColorScheme() ?? "light";
  const isDark = colorScheme === "dark";

  const ai = useSettingsStore((s) => s.ai);
  const setAIEnabled = useSettingsStore((s) => s.setAIEnabled);
  const setAIMode = useSettingsStore((s) => s.setAIMode);

  const handleToggle = (enabled: boolean) => {
    setAIEnabled(enabled);
  };

  return (
    <View className="px-6 mt-6">
      <Text className="text-lg text-text-primary font-sans font-semibold mb-4">
        AI
      </Text>

      <View className="bg-surface border border-border rounded-2xl overflow-hidden">
        {/* Enable AI Toggle */}
        <View className="flex-row items-center px-4 py-3.5 border-b border-border">
          <View
            className={`w-9 h-9 rounded-xl items-center justify-center mr-3 ${
              ai.enabled ? "bg-bg" : "bg-bg"
            }`}
          >
            <Ionicons
              name="hardware-chip-outline"
              size={18}
              color={
                ai.enabled
                  ? "#F6F4E9"
                  : isDark
                    ? "#A8A28E"
                    : "#6B6548"
              }
            />
          </View>
          <View className="flex-1">
            <Text className="text-base font-sans font-semibold text-text-primary">
              Enable AI
            </Text>
            <Text className="text-sm text-text-secondary font-sans mt-0.5">
              {ai.enabled
                ? ai.mode === "on-device"
                  ? "On-Device AI"
                  : "Cloud AI"
                : "AI features are disabled"}
            </Text>
          </View>
          <Switch
            value={ai.enabled}
            onValueChange={handleToggle}
            trackColor={{
              false: isDark ? "#2a2a22" : "#e8e6d8",
              true: isDark ? "#D4A017" : "#8A7000",
            }}
            thumbColor={
              ai.enabled
                ? "#F6F4E9"
                : isDark
                  ? "#A8A28E"
                  : "#F6F4E9"
            }
          />
        </View>

        {ai.enabled && (
          <>
            {/* Mode selector: On-Device | Cloud */}
            <View className="px-4 py-3 border-b border-border">
              <Text className="text-sm font-sans font-semibold text-text-secondary mb-2">
                Mode
              </Text>
              <View className="flex-row gap-2">
                <Pressable
                  onPress={() => setAIMode("on-device")}
                  className={`flex-1 items-center py-2 rounded-xl border active:opacity-80 ${
                    ai.mode === "on-device"
                      ? "bg-primary/15 border-primary"
                      : "bg-bg border-border"
                  }`}
                >
                  <Text
                    className={`text-sm font-sans font-medium ${
                      ai.mode === "on-device"
                        ? "text-text-primary"
                        : "text-text-secondary"
                    }`}
                  >
                    On-Device
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => setAIMode("cloud")}
                  className={`flex-1 items-center py-2 rounded-xl border active:opacity-80 ${
                    ai.mode === "cloud"
                      ? "bg-primary/15 border-primary"
                      : "bg-bg border-border"
                  }`}
                >
                  <Text
                    className={`text-sm font-sans font-medium ${
                      ai.mode === "cloud"
                        ? "text-text-primary"
                        : "text-text-secondary"
                    }`}
                  >
                    Cloud
                  </Text>
                </Pressable>
              </View>
            </View>

            {ai.mode === "on-device" && <OnDevicePanel />}
            {ai.mode === "cloud" && <CloudPanel />}
          </>
        )}
      </View>
    </View>
  );
}
