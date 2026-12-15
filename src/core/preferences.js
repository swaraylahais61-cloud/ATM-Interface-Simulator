// Accessibility and Voice Guidance user preferences with safe local persistence.

import { SPEECH_ACCENT_IDS } from './voice-commands.js';

export const PREFS_STORAGE_KEY = 'secure-atm:prefs:v1';

export const VOICE_LANG_OPTIONS = Object.freeze(['auto', 'en', 'id', 'fr', 'es']);

export const DEFAULT_PREFERENCES = Object.freeze({
  accessibleMode: false,
  highContrast: false,
  largeText: false,
  reducedMotion: false,
  keyboardMode: false,
  visualCaptions: false,
  privacyMode: false,
  voiceEnabled: false,
  voiceLang: 'auto',
  speechAccent: 'auto',
  voiceRate: 1.0,
  voiceVolume: 0.9,
});

function getDefaultStorage() {
  try {
    return globalThis.localStorage || null;
  } catch {
    return null;
  }
}

function clamp(n, min, max, fallback) {
  const v = Number(n);
  if (!Number.isFinite(v)) return fallback;
  return Math.min(max, Math.max(min, Math.round(v * 100) / 100));
}

export function normalizePreferences(raw = {}) {
  const src = raw && typeof raw === 'object' ? raw : {};
  return {
    accessibleMode: Boolean(src.accessibleMode),
    highContrast: Boolean(src.highContrast),
    largeText: Boolean(src.largeText),
    reducedMotion: Boolean(src.reducedMotion),
    keyboardMode: Boolean(src.keyboardMode),
    visualCaptions: Boolean(src.visualCaptions),
    privacyMode: Boolean(src.privacyMode),
    voiceEnabled: Boolean(src.voiceEnabled),
    voiceLang: VOICE_LANG_OPTIONS.includes(src.voiceLang) ? src.voiceLang : DEFAULT_PREFERENCES.voiceLang,
    speechAccent: SPEECH_ACCENT_IDS.includes(src.speechAccent) ? src.speechAccent : DEFAULT_PREFERENCES.speechAccent,
    voiceRate: clamp(src.voiceRate, 0.7, 1.4, DEFAULT_PREFERENCES.voiceRate),
    voiceVolume: clamp(src.voiceVolume, 0.1, 1.0, DEFAULT_PREFERENCES.voiceVolume),
  };
}

export function loadPreferences(storage = getDefaultStorage()) {
  if (!storage) return { ...DEFAULT_PREFERENCES };
  try {
    const raw = storage.getItem(PREFS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_PREFERENCES };
    return normalizePreferences(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_PREFERENCES };
  }
}

export function savePreferences(prefs, storage = getDefaultStorage()) {
  const clean = normalizePreferences(prefs);
  if (!storage) return clean;
  try {
    storage.setItem(PREFS_STORAGE_KEY, JSON.stringify(clean));
  } catch {
    // Storage is optional.
  }
  return clean;
}
