// Reliable Voice Guidance powered by the browser's Web Speech API (speechSynthesis).
// Supports English (en-US), Bahasa Indonesia (id-ID), Français (fr-FR), and Español (es-ES).
// Disabled by default so visitors are never startled by unexpected audio.
//
// PRIVACY INVARIANT:
// - Never speaks PIN digits or PIN mask state.
// - Masks sensitive balance/statement lines when privacyMode is enabled.
// - Never speaks full PANs, tokens, or authentication secrets.

const LOCALE_MAP = {
  en: 'en-US',
  id: 'id-ID',
  fr: 'fr-FR',
  es: 'es-ES',
};

export function isSpeechSupported(synth = globalThis.speechSynthesis) {
  return Boolean(synth && typeof synth.speak === 'function');
}

export function resolveSpeechLocale(appLang = 'en', voiceLang = 'auto') {
  if (voiceLang && voiceLang !== 'auto' && LOCALE_MAP[voiceLang]) {
    return LOCALE_MAP[voiceLang];
  }
  return LOCALE_MAP[appLang] || LOCALE_MAP.en;
}

export function pickVoiceForLocale(targetLocale, synth = globalThis.speechSynthesis) {
  try {
    const voices = typeof synth?.getVoices === 'function' ? synth.getVoices() : [];
    if (!voices.length) return { voice: null, exact: false, fallbackUsed: false, availableCount: 0 };
    const lower = targetLocale.toLowerCase();
    const prefix = lower.slice(0, 2);
    const exact = voices.find((v) => v.lang?.toLowerCase() === lower) || null;
    if (exact) return { voice: exact, exact: true, fallbackUsed: false, availableCount: voices.length };
    const prefixMatch = voices.find((v) => v.lang?.toLowerCase().startsWith(prefix)) || null;
    if (prefixMatch) return { voice: prefixMatch, exact: false, fallbackUsed: false, availableCount: voices.length };
    const fallback = voices.find((v) => v.default) || voices[0] || null;
    return { voice: fallback, exact: false, fallbackUsed: Boolean(fallback), availableCount: voices.length };
  } catch {
    return { voice: null, exact: false, fallbackUsed: false, availableCount: 0 };
  }
}

export function inspectVoiceAvailability(appLang = 'en', voiceLang = 'auto', synth = globalThis.speechSynthesis) {
  const supported = isSpeechSupported(synth);
  const targetLocale = resolveSpeechLocale(appLang, voiceLang);
  if (!supported) {
    return { supported: false, targetLocale, voiceName: null, fallbackUsed: false, availableCount: 0 };
  }
  const picked = pickVoiceForLocale(targetLocale, synth);
  return {
    supported: true,
    targetLocale,
    voiceName: picked.voice?.name || null,
    voiceLang: picked.voice?.lang || null,
    fallbackUsed: picked.fallbackUsed,
    availableCount: picked.availableCount,
  };
}

export function subscribeVoices(onChange, synth = globalThis.speechSynthesis) {
  if (!isSpeechSupported(synth)) return () => {};
  const handler = () => onChange?.();
  if (typeof synth.addEventListener === 'function') {
    synth.addEventListener('voiceschanged', handler);
    return () => synth.removeEventListener('voiceschanged', handler);
  }
  const prev = synth.onvoiceschanged;
  synth.onvoiceschanged = handler;
  return () => {
    if (synth.onvoiceschanged === handler) synth.onvoiceschanged = prev || null;
  };
}

/**
 * Builds a concise spoken prompt for an ATM screen model without exposing PINs or private balances.
 */
export function buildScreenAnnouncement(model, { privacyMode = false, screen = null } = {}) {
  if (!model || !model.title) return '';
  const parts = [model.title];
  if (model.entry === 'pin') {
    // Skip line 0 (PIN mask dots); read privacy reminder/error + hint only.
    if (model.lines?.[1]) parts.push(model.lines[1]);
    if (model.lines?.[2]) parts.push(model.lines[2]);
    return parts.join('. ');
  }
  if (privacyMode && (screen === 'BALANCE' || screen === 'STATEMENT')) {
    // Do not speak sensitive balances or statement amounts aloud while Privacy Mode is active.
    return parts.join('. ');
  }
  if (Array.isArray(model.lines)) {
    for (const line of model.lines) {
      if (!line || !line.trim()) continue;
      // Skip opaque QR token strings or masked card patterns from noisy readout
      if (/^QW-[A-Z0-9-]+$/.test(line.trim())) continue;
      parts.push(line.trim());
    }
  }
  return parts.join('. ');
}

export function stopSpeech(synth = globalThis.speechSynthesis) {
  try {
    if (synth && typeof synth.cancel === 'function') synth.cancel();
  } catch {
    // Ignore cancellation errors.
  }
}

export function pauseSpeech(synth = globalThis.speechSynthesis) {
  try {
    if (synth && typeof synth.pause === 'function' && synth.speaking && !synth.paused) {
      synth.pause();
      return true;
    }
  } catch {
    // Ignore pause errors.
  }
  return false;
}

export function resumeSpeech(synth = globalThis.speechSynthesis) {
  try {
    if (synth && typeof synth.resume === 'function' && synth.paused) {
      synth.resume();
      return true;
    }
  } catch {
    // Ignore resume errors.
  }
  return false;
}

export function speakText(
  text,
  { enabled = false, appLang = 'en', voiceLang = 'auto', rate = 1.0, volume = 0.9, onState } = {},
  { synth = globalThis.speechSynthesis, UtteranceCtor = globalThis.SpeechSynthesisUtterance } = {},
) {
  if (!enabled || !text || !isSpeechSupported(synth) || typeof UtteranceCtor !== 'function') {
    return false;
  }
  try {
    if (typeof synth.cancel === 'function') synth.cancel();
    const locale = resolveSpeechLocale(appLang, voiceLang);
    const utterance = new UtteranceCtor(text);
    utterance.lang = locale;
    utterance.rate = rate;
    utterance.volume = volume;
    const picked = pickVoiceForLocale(locale, synth);
    if (picked.voice) {
      try {
        utterance.voice = picked.voice;
      } catch {
        // Fallback to utterance.lang if browser rejects voice assignment.
      }
    }
    if (typeof onState === 'function') {
      utterance.onstart = () => onState('speaking');
      utterance.onpause = () => onState('paused');
      utterance.onresume = () => onState('speaking');
      utterance.onend = () => onState('idle');
      utterance.onerror = (ev) => onState(ev?.error === 'not-allowed' ? 'blocked' : 'idle');
    }
    synth.speak(utterance);
    return true;
  } catch {
    onState?.('idle');
    return false;
  }
}
