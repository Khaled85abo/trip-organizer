import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { useState, type ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { TimelineActivity } from '@/lib/parse/timeline';
import { useEasyRead } from '@/lib/easyRead/useEasyRead';
import en from '@/messages/en.json';
import { EasyTextEditor } from './EasyTextEditor';
import { StepText } from './StepText';

const show = (ui: ReactNode) =>
  render(
    <NextIntlClientProvider locale="en" messages={en} timeZone="UTC">
      {ui}
    </NextIntlClientProvider>,
  );
const step = (over: Partial<TimelineActivity> = {}) =>
  ({
    type: 'gathering',
    config: {},
    description: { default: 'We gather at the quay at nine. Bring a warm jacket.' },
    ...over,
  }) as TimelineActivity;
const easier = { default: 'Come at nine. Bring a jacket.' };
const button = (name: string) => screen.queryByRole('button', { name });

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.unstubAllGlobals();
});

describe('what a step says', () => {
  it('is the whole text, with the easier version a tap away', () => {
    show(<StepText activity={step({ easyText: easier })} />);
    expect(screen.getByText('We gather at the quay at nine. Bring a warm jacket.')).toBeTruthy();
    fireEvent.click(button('Easier to read')!);
    expect(screen.getByText('Come at nine.')).toBeTruthy();
    expect(screen.queryByText(/We gather/)).toBeNull();
    fireEvent.click(button('Show the whole text')!);
    expect(screen.getByText(/We gather/)).toBeTruthy();
  });

  it('is the easier version first when it is chosen on this phone, or the simple view is', () => {
    for (const key of ['to_easy', 'to_simple']) {
      localStorage.setItem(key, '1');
      show(<StepText activity={step({ easyText: easier })} />);
      expect(screen.getByText('Bring a jacket.')).toBeTruthy();
      expect(button('Show the whole text')).toBeTruthy();
      cleanup();
      localStorage.clear();
    }
  });

  it('stands one sentence at a time where nobody wrote an easier version', () => {
    localStorage.setItem('to_easy', '1');
    show(<StepText activity={step()} />);
    expect(screen.getByText('We gather at the quay at nine.')).toBeTruthy();
    expect(screen.getByText('Bring a warm jacket.')).toBeTruthy();
    expect(button('Show the whole text')).toBeNull();
  });

  it('has a briefing’s own text too, and nothing where a step says nothing', () => {
    show(
      <StepText
        activity={step({ type: 'briefing', config: { body: { default: 'Wear a life vest.' } } })}
      />,
    );
    expect(screen.getByText('Wear a life vest.')).toBeTruthy();
    expect(screen.getByText(/We gather/)).toBeTruthy();
    cleanup();
    const { container } = show(<StepText activity={step({ description: null })} />);
    expect(container.innerHTML).toBe('');
  });

  it('is read aloud, as it stands, only by a voice on the phone', () => {
    const speak = vi.fn();
    const voices = [{ lang: 'en-GB', localService: false, default: true, voiceURI: 'cloud' }];
    vi.stubGlobal('SpeechSynthesisUtterance', function (this: { text: string }, text: string) {
      this.text = text;
    });
    vi.stubGlobal('speechSynthesis', { getVoices: () => voices, cancel: vi.fn(), speak });
    show(<StepText activity={step({ easyText: easier })} />);
    expect(button('Read it to me')).toBeNull();
    cleanup();
    voices.push({ lang: 'en-GB', localService: true, default: false, voiceURI: 'own' });
    show(<StepText activity={step({ easyText: easier })} />);
    fireEvent.click(button('Easier to read')!);
    fireEvent.click(button('Read it to me')!);
    expect(speak.mock.calls.map(([u]) => (u as { text: string }).text)).toEqual([
      'Come at nine.',
      'Bring a jacket.',
    ]);
    expect(button('Stop reading')).toBeTruthy();
  });
});

describe('the choice on this phone', () => {
  it('cannot be turned off while the simple view needs it', () => {
    const seen: ReturnType<typeof useEasyRead>[] = [];
    const Probe = () => {
      seen.push(useEasyRead());
      return null;
    };
    render(<Probe />);
    expect(seen.at(-1)).toMatchObject({ on: false, bySimple: false });
    cleanup();
    localStorage.setItem('to_simple', '1');
    render(<Probe />);
    expect(seen.at(-1)).toMatchObject({ on: true, bySimple: true });
  });
});

describe('writing an easier version', () => {
  function Editor() {
    const [value, setValue] = useState('');
    return <EasyTextEditor value={value} onChange={setValue} />;
  }
  it('says what makes a text hard, and when it is easy', () => {
    show(<Editor />);
    fireEvent.click(button('Write an easier version')!);
    const field = screen.getByRole('textbox');
    const long = `Our transportation leaves ${'and then '.repeat(8)}again.`;
    fireEvent.change(field, { target: { value: long } });
    const status = () => screen.getByRole('status').textContent;
    expect(status()).toContain('“Our transportation leaves and then…”, 20 words');
    expect(status()).toContain('Long words: transportation');
    fireEvent.change(field, { target: { value: 'The bus leaves at nine.' } });
    expect(status()).toBe('Short sentences and short words: easy to read.');
    fireEvent.change(field, { target: { value: '' } });
    expect(screen.queryByRole('status')).toBeNull();
  });
});
