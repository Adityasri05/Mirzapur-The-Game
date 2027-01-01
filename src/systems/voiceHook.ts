/**
 * Optional Voice-Over Hook Interface (Milestone 3A Scaffolding)
 * Zero external audio assets required; silent by default.
 * External audio packs or Web Speech API narration can subscribe via `registerVoiceProvider`.
 */
export interface VoiceLinePayload {
  gender?: string;
  volume?: number;
  voiceLineId: string;
  speaker: string;
  text: string;
  language?: 'hi-IN' | 'en-IN';
}

export interface VoiceProvider {
  play(payload: VoiceLinePayload): void;
  stop(): void;
}

let activeProvider: VoiceProvider | null = null;
let voiceEnabled = true;

export function registerVoiceProvider(provider: VoiceProvider | null): void {
  activeProvider = provider;
}

export function setVoiceOverEnabled(enabled: boolean): void {
  voiceEnabled = enabled;
  if (!enabled) stopVoiceLine();
}

export function isVoiceOverEnabled(): boolean {
  return voiceEnabled;
}

export function playVoiceLine(payload: VoiceLinePayload): void {
  if (!voiceEnabled) return;
  if (activeProvider) {
    activeProvider.play(payload);
    return;
  }
  // Optional lightweight fallback using browser Web Speech API if user enables voice-over
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(payload.text);
      utter.lang = payload.language ?? 'hi-IN';
      const voices=window.speechSynthesis.getVoices();
      const female=payload.gender==='female';
      const match=female?/female|swara|kalpana|heera|zira|samantha|veena|neerja/i:/\bmale\b|madhur|hemant|ravi|david|prabhat/i;
      const local=voices.filter(v=>v.lang.toLowerCase().startsWith(utter.lang.slice(0,2)));
      const voice=local.find(v=>match.test(v.name))??local.find(v=>v.lang===utter.lang);
      if(voice)utter.voice=voice;
      utter.volume=payload.volume??.8;
      utter.pitch=female?1.09:.94;
      utter.rate = 0.96;
      window.speechSynthesis.speak(utter);
    } catch {
      // Ignore speech synthesis errors on unsupported browsers
    }
  }
}

export function stopVoiceLine(): void {
  if (activeProvider) {
    activeProvider.stop();
    return;
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // Ignore
    }
  }
}
