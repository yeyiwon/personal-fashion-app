import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core';

// Typed bridge to ios/App/App/BelloNativePlugin.swift. On the web every call is unavailable.
export interface NativeStatus { ios: string; model: string; glass: boolean; foundationModels: string; korean: boolean; languages: string[] }
export interface BelloNativePlugin {
  status(): Promise<NativeStatus>;
  structured(o: { text: string }): Promise<{ occasion: string; wantsOutfit: boolean; garmentWords: string[]; reply: string; ms: number }>;
  toolDemo(o: { text: string }): Promise<{ answer: string; toolCalls: string[]; ms: number }>;
  resolveWardrobeQuery(o: { requestId: string; json: string }): Promise<void>;
  analyzeImage(o: { base64: string }): Promise<{ labels: { label: string; confidence: number }[]; text: string[]; subjects: number; ms: number }>;
  showGlassControl(o: { pinned: boolean }): Promise<void>;
  setGlassState(o: { pinned: boolean }): Promise<void>;
  hideGlassControl(): Promise<void>;
  // STEP 10 Native Capability Layer
  capabilities(): Promise<NativeCapabilities>;
  haptic(o: { event: 'selection' | 'lightImpact' | 'snap' | 'commit' | 'success' | 'warning' | 'error' }): Promise<{ nativeMs: number }>;
  chat(o: { requestId: string; prompt: string; instructions?: string }): Promise<{ accepted: boolean }>;
  cancelChat(o: { requestId: string }): Promise<{ cancelled: boolean }>;
  cutout(o: { base64: string }): Promise<{ instances: number; png?: string; width?: number; height?: number; ms: number }>;
  recognizeText(o: { base64: string }): Promise<{ lines: { text: string; confidence: number }[]; ms: number }>;
  addListener(event: 'llm', fn: (e: NativeLlmEvent) => void): Promise<PluginListenerHandle>;
  addListener(event: 'thermal', fn: (e: { state: NativeCapabilities['thermal'] }) => void): Promise<PluginListenerHandle>;
  addListener(event: 'memoryWarning', fn: () => void): Promise<PluginListenerHandle>;
  addListener(event: 'power', fn: (e: { lowPower: boolean }) => void): Promise<PluginListenerHandle>;
  addListener(event: 'wardrobeQuery', fn: (e: { requestId: string; query: string }) => void): Promise<PluginListenerHandle>;
  addListener(event: 'glassAction', fn: (e: { action: 'pin' | 'swap' | 'save'; pinned: boolean }) => void): Promise<PluginListenerHandle>;
}
export interface NativeCapabilities {
  platform: 'ios'; ios: string; model: string; memoryGB: number; cores: number;
  thermal: 'nominal' | 'fair' | 'serious' | 'critical' | 'unknown'; lowPower: boolean; glass: boolean; foregroundMask: boolean;
  /** available · device-not-eligible · apple-intelligence-off · model-not-ready · requires-ios-26 · framework-missing · unavailable: … */
  foundationModels: string; korean: boolean;
}
export interface NativeLlmEvent { requestId: string; text: string; done: boolean; firstTokenMs?: number; ms?: number; cancelled?: boolean; error?: string; toolCalls?: string[] }
export const isNativeApp = () => Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'ios';
export const BelloNative = registerPlugin<BelloNativePlugin>('BelloNative');
