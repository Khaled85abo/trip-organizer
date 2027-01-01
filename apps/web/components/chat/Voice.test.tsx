import { fireEvent, render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Recorder } from '@/lib/voice/useRecorder';
import messages from '@/messages/en.json';
import { VoiceComposer } from './VoiceComposer';
import { VoicePlayer } from './VoicePlayer';

/** Voice messages on the screen (docs/plans/in-good-company.md, section 6). */
const played: HTMLMediaElement[] = [];
const show = (ui: ReactNode) =>
  render(
    <NextIntlClientProvider locale="en" messages={messages} timeZone="UTC">
      {ui}
    </NextIntlClientProvider>,
  );

beforeEach(() => {
  played.length = 0;
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(function (
    this: HTMLMediaElement,
  ) {
    played.push(this);
    this.dispatchEvent(new Event('playing'));
    return Promise.resolve();
  });
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(function (
    this: HTMLMediaElement,
  ) {
    this.dispatchEvent(new Event('pause'));
  });
});

const peaks = Array.from({ length: 40 }, (_, i) => i);

describe('VoicePlayer', () => {
  it('plays, pauses, and goes faster', () => {
    show(<VoicePlayer src="https://files.test/a.m4a" seconds={65} peaks={peaks} />);
    expect(screen.queryByRole('button', { name: /Speed/ })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Play the voice message, 1:05' }));
    expect(played[0]!.src).toBe('https://files.test/a.m4a');
    fireEvent.click(screen.getByRole('button', { name: 'Speed: 1×' }));
    expect(played[0]!.playbackRate).toBe(1.5);
    fireEvent.click(screen.getByRole('button', { name: 'Speed: 1.5×' }));
    fireEvent.click(screen.getByRole('button', { name: 'Speed: 2×' }));
    expect(played[0]!.playbackRate).toBe(1);
    fireEvent.click(screen.getByRole('button', { name: 'Pause' }));
    expect(screen.getByRole('button', { name: /Play/ })).toBeTruthy();
  });

  it('lets one message be heard at a time', () => {
    show(
      <>
        <VoicePlayer src="https://files.test/a.m4a" seconds={5} peaks={peaks} />
        <VoicePlayer src="https://files.test/b.m4a" seconds={9} peaks={peaks} />
      </>,
    );
    fireEvent.click(screen.getByRole('button', { name: /0:05/ }));
    fireEvent.click(screen.getByRole('button', { name: /0:09/ }));
    expect(screen.getByRole('button', { name: /0:05/ })).toBeTruthy();
    expect(screen.getAllByRole('button', { name: 'Pause' })).toHaveLength(1);
  });

  it('says so when it cannot be played', () => {
    show(<VoicePlayer src={undefined} seconds={5} peaks={peaks} />);
    fireEvent.click(screen.getByRole('button', { name: /Play/ }));
    expect(screen.getByRole('alert').textContent).toMatch(/cannot be played/);
  });
});

describe('VoiceComposer', () => {
  const recorder = (state: Recorder['state']): Recorder => ({
    available: true,
    state,
    start: vi.fn(),
    stop: vi.fn(),
    discard: vi.fn(),
    take: vi.fn(),
  });

  it('stops or throws away while it records', () => {
    const r = recorder({ step: 'recording', seconds: 62, levels: [0.1, 0.2] });
    show(<VoiceComposer recorder={r} words="" onWords={vi.fn()} onSend={vi.fn()} />);
    expect(screen.getByText('1:02')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Stop recording' }));
    expect(r.stop).toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Throw away' }));
    expect(r.discard).toHaveBeenCalled();
  });

  it('says when the end is near', () => {
    const r = recorder({ step: 'recording', seconds: 110, levels: [] });
    show(<VoiceComposer recorder={r} words="" onWords={vi.fn()} onSend={vi.fn()} />);
    expect(screen.getByText('10 seconds left')).toBeTruthy();
  });

  it('can be heard and given words before it is sent, and sent without them', () => {
    const onSend = vi.fn();
    const onWords = vi.fn();
    const recording = { blob: new Blob(['x']), url: 'blob:voice', seconds: 4, peaks };
    show(
      <VoiceComposer
        recorder={recorder({ step: 'ready', recording })}
        words=""
        onWords={onWords}
        onSend={onSend}
      />,
    );
    expect(screen.getByRole('button', { name: 'Play the voice message, 0:04' })).toBeTruthy();
    fireEvent.change(screen.getByLabelText(/in words, for those who cannot listen/), {
      target: { value: 'We are late' },
    });
    expect(onWords).toHaveBeenCalledWith('We are late');
    fireEvent.click(screen.getByRole('button', { name: 'Send the voice message' }));
    expect(onSend).toHaveBeenCalled();
  });
});
