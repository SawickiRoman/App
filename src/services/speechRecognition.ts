import { NativeEventEmitter, NativeModules, Platform } from 'react-native';

const PARTIAL_EVENT = 'GoFitSpeechRecognitionPartial';
const FINAL_EVENT = 'GoFitSpeechRecognitionFinal';
const ERROR_EVENT = 'GoFitSpeechRecognitionError';

interface NativeSpeechRecognitionModule {
  isRecognitionAvailable(): Promise<boolean>;
  isOnDeviceRecognitionAvailable(): Promise<boolean>;
  checkRecognitionSupport(
    languageTag?: string,
    preferOnDevice?: boolean,
  ): Promise<SpeechRecognitionSupportStatus>;
  requestModelDownload(languageTag?: string): Promise<boolean>;
  openSpeechSettings(): Promise<void>;
  startListening(languageTag?: string, preferOnDevice?: boolean): Promise<{ onDevice: boolean }>;
  stopListening(): Promise<void>;
  cancelListening(): Promise<void>;
}

interface SpeechTextEvent {
  text?: string;
  alternatives?: string[];
  languageTag?: string;
}

interface SpeechErrorEvent {
  code?: string;
  message?: string;
}

export interface SpeechRecognitionStartOptions {
  languageTag?: string;
  preferOnDevice?: boolean;
}

export type SpeechRecognitionLanguageStatus =
  | 'installed'
  | 'online'
  | 'downloadable'
  | 'pending'
  | 'unsupported'
  | 'unknown';

export interface SpeechRecognitionSupportStatus {
  available: boolean;
  onDevice: boolean;
  languageStatus: SpeechRecognitionLanguageStatus;
  reason?: string;
  installedLanguages?: string[];
  supportedLanguages?: string[];
  pendingLanguages?: string[];
}

export interface SpeechRecognitionListeners {
  onPartialResult?: (text: string) => void;
  onFinalResult?: (event: { text: string; alternatives: string[]; languageTag?: string }) => void;
  onError?: (error: { code: string; message: string }) => void;
}

function getNativeModule(): NativeSpeechRecognitionModule | undefined {
  return NativeModules.GoFitSpeechRecognition as NativeSpeechRecognitionModule | undefined;
}

export async function isSpeechRecognitionAvailable(): Promise<boolean> {
  if (Platform.OS !== 'android') {
    return false;
  }

  return (await getNativeModule()?.isRecognitionAvailable()) ?? false;
}

export async function isOnDeviceSpeechRecognitionAvailable(): Promise<boolean> {
  if (Platform.OS !== 'android') {
    return false;
  }

  return (await getNativeModule()?.isOnDeviceRecognitionAvailable()) ?? false;
}

export async function checkRecognitionSupport(
  options: SpeechRecognitionStartOptions = {},
): Promise<SpeechRecognitionSupportStatus> {
  const nativeModule = getNativeModule();

  if (Platform.OS !== 'android' || !nativeModule) {
    return {
      available: false,
      onDevice: false,
      languageStatus: 'unsupported',
      reason: 'platform_unavailable',
    };
  }

  return nativeModule.checkRecognitionSupport(options.languageTag, options.preferOnDevice ?? true);
}

export async function requestModelDownload(options: { languageTag?: string } = {}): Promise<boolean> {
  const nativeModule = getNativeModule();

  if (Platform.OS !== 'android' || !nativeModule) {
    return false;
  }

  return nativeModule.requestModelDownload(options.languageTag);
}

export async function openSpeechSettings(): Promise<void> {
  const nativeModule = getNativeModule();

  if (Platform.OS !== 'android' || !nativeModule) {
    return;
  }

  await nativeModule.openSpeechSettings();
}

export async function startListening(
  options: SpeechRecognitionStartOptions = {},
): Promise<{ onDevice: boolean }> {
  const nativeModule = getNativeModule();

  if (Platform.OS !== 'android' || !nativeModule) {
    throw new Error('Speech recognition is only available on Android.');
  }

  return nativeModule.startListening(options.languageTag, options.preferOnDevice ?? true);
}

export async function stopListening(): Promise<void> {
  await getNativeModule()?.stopListening();
}

export async function cancelListening(): Promise<void> {
  await getNativeModule()?.cancelListening();
}

export function addSpeechRecognitionListeners(
  listeners: SpeechRecognitionListeners,
): () => void {
  const nativeModule = getNativeModule();

  if (!nativeModule) {
    return () => undefined;
  }

  const emitter = new NativeEventEmitter(nativeModule as never);
  const subscriptions = [
    emitter.addListener(PARTIAL_EVENT, (event: SpeechTextEvent) => {
      listeners.onPartialResult?.(event.text ?? '');
    }),
    emitter.addListener(FINAL_EVENT, (event: SpeechTextEvent) => {
      listeners.onFinalResult?.({
        text: event.text ?? '',
        alternatives: event.alternatives ?? [],
        languageTag: event.languageTag,
      });
    }),
    emitter.addListener(ERROR_EVENT, (event: SpeechErrorEvent) => {
      listeners.onError?.({
        code: event.code ?? 'unknown',
        message: event.message ?? '',
      });
    }),
  ];

  return () => {
    subscriptions.forEach((subscription) => subscription.remove());
  };
}

export const speechRecognition = {
  addSpeechRecognitionListeners,
  cancelListening,
  checkRecognitionSupport,
  isOnDeviceSpeechRecognitionAvailable,
  isSpeechRecognitionAvailable,
  openSpeechSettings,
  requestModelDownload,
  startListening,
  stopListening,
};
