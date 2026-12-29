import { describe, expect, it } from 'vitest';
import { pickVoice } from './readAloud';

const voice = (voiceURI: string, lang: string, over: object = {}) => ({
  voiceURI,
  lang,
  localService: true,
  default: false,
  ...over,
});

describe('the voice that reads aloud', () => {
  const voices = [
    voice('server', 'sv-SE', { localService: false }),
    voice('alva', 'sv_SE'),
    voice('daniel', 'en-GB'),
    voice('samantha', 'en-US', { default: true }),
  ];

  it('is one on the phone in the member’s language, its default first', () => {
    expect(pickVoice(voices, 'sv')?.voiceURI).toBe('alva');
    expect(pickVoice(voices, 'en')?.voiceURI).toBe('samantha');
  });

  it('is none rather than one that sends the text away or speaks another language', () => {
    expect(pickVoice([voices[0]!], 'sv')).toBeNull();
    expect(pickVoice(voices, 'fa')).toBeNull();
    // Filipino is not Finnish.
    expect(pickVoice([voice('rosa', 'fil-PH')], 'fi')).toBeNull();
  });
});
