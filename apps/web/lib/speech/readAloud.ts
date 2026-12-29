'use client';

import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';

/**
 * Reading aloud with the phone's own voice (docs/plans/quiet-helpers.md,
 * section 6). Only voices that live on the phone are used: a browser may also
 * offer voices that send the text to a server, and those need the network.
 */
export type VoiceLike = Pick<
  SpeechSynthesisVoice,
  'lang' | 'localService' | 'default' | 'voiceURI'
>;

/** The phone's voice for a language, its default one first; null when it has none. */
export function pickVoice<T extends VoiceLike>(voices: readonly T[], locale: string): T | null {
  // Android writes "sv_SE" where the standard says "sv-SE".
  const own = voices.filter(
    (v) => v.localService && v.lang.toLowerCase().split(/[-_]/)[0] === locale.split('-')[0],
  );
  return own.find((v) => v.default) ?? own[0] ?? null;
}

const synth = () =>
  typeof window !== 'undefined' && 'speechSynthesis' in window ? window.speechSynthesis : null;

function subscribe(onChange: () => void) {
  const s = synth();
  // Some browsers load their voices late, and Safari has no such event at all.
  s?.addEventListener?.('voiceschanged', onChange);
  return () => s?.removeEventListener?.('voiceschanged', onChange);
}

export function useReadAloud(locale: string) {
  const voiceURI = useSyncExternalStore(
    subscribe,
    () => pickVoice(synth()?.getVoices() ?? [], locale)?.voiceURI ?? null,
    () => null,
  );
  const [reading, setReading] = useState(false);

  const stop = useCallback(() => {
    synth()?.cancel();
    setReading(false);
  }, []);
  // Leaving the screen ends the reading.
  useEffect(() => () => synth()?.cancel(), []);

  const read = (lines: readonly string[]) => {
    const s = synth();
    const voice = s?.getVoices().find((v) => v.voiceURI === voiceURI);
    const spoken = lines.filter((line) => line.trim());
    if (!s || !voice || !spoken.length) return;
    s.cancel();
    setReading(true);
    spoken.forEach((line, i) => {
      const say = new SpeechSynthesisUtterance(line);
      say.voice = voice;
      say.lang = voice.lang.replace('_', '-');
      say.rate = 0.9;
      if (i === spoken.length - 1) say.onend = () => setReading(false);
      say.onerror = () => setReading(false);
      s.speak(say);
    });
  };
  return { available: voiceURI !== null, reading, read, stop };
}
