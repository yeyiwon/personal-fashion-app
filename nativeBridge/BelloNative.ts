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
  addListener(event: 'wardrobeQuery', fn: (e: { requestId: string; query: string }) => void): Promise<PluginListenerHandle>;
  addListener(event: 'glassAction', fn: (e: { action: 'pin' | 'swap' | 'save'; pinned: boolean }) => void): Promise<PluginListenerHandle>;
}
export const isNativeApp = () => Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'ios';
export const BelloNative = registerPlugin<BelloNativePlugin>('BelloNative');
