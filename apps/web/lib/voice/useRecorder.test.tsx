import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { takeTurn } from './turn';
import { useRecorder } from './useRecorder';

/** Recording a voice message (docs/plans/in-good-company.md, section 6). */
const letGo = vi.fn();
const getUserMedia = vi.fn();

class FakeRecorder {
  static isTypeSupported = (type: string) => type.startsWith('audio/webm');
  state = 'inactive';
  mimeType: string;
  ondataavailable?: (event: { data: Blob }) => void;
  onstop?: () => void;
  constructor(_stream: unknown, options: { mimeType: string }) {
    this.mimeType = options.mimeType;
  }
  start() {
    this.state = 'recording';
  }
  stop() {
    this.state = 'inactive';
    this.ondataavailable?.({ data: new Blob(['sound'], { type: this.mimeType }) });
    this.onstop?.();
  }
}

describe('useRecorder', () => {
  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.stubGlobal('MediaRecorder', FakeRecorder);
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: { getUserMedia },
    });
    getUserMedia.mockReset().mockResolvedValue({ getTracks: () => [{ stop: letGo }] });
    letGo.mockReset();
    URL.createObjectURL = vi.fn(() => 'blob:voice');
    URL.revokeObjectURL = vi.fn();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  const recording = async () => {
    const hook = renderHook(() => useRecorder());
    await act(() => hook.result.current.start());
    return hook;
  };

  it('records between two taps, and lets the microphone go', async () => {
    const { result } = await recording();
    expect(result.current.state.step).toBe('recording');
    act(() => void vi.advanceTimersByTime(3000));
    act(() => result.current.stop());
    expect(letGo).toHaveBeenCalledTimes(1);
    const { state } = result.current;
    if (state.step !== 'ready') throw new Error(state.step);
    expect(state.recording.seconds).toBeCloseTo(3, 0);
    expect(state.recording.blob.type).toContain('audio/webm');
    act(() => void result.current.take());
    expect(result.current.state).toEqual({ step: 'idle' });
    // Whoever took it plays it: the link stays.
    expect(URL.revokeObjectURL).not.toHaveBeenCalled();
  });

  it('stops by itself after two minutes', async () => {
    const { result } = await recording();
    act(() => void vi.advanceTimersByTime(125_000));
    const { state } = result.current;
    if (state.step !== 'ready') throw new Error(state.step);
    expect(state.recording.seconds).toBe(120);
  });

  it('keeps nothing that is thrown away', async () => {
    const { result } = await recording();
    act(() => void vi.advanceTimersByTime(2000));
    act(() => result.current.discard());
    expect(result.current.state).toEqual({ step: 'idle' });
    expect(letGo).toHaveBeenCalled();
    expect(URL.createObjectURL).not.toHaveBeenCalled();
  });

  it('stops when another sound starts', async () => {
    const { result } = await recording();
    act(() => void vi.advanceTimersByTime(2000));
    act(() => void takeTurn(() => undefined));
    expect(result.current.state.step).toBe('ready');
  });

  it('says what went wrong', async () => {
    getUserMedia.mockRejectedValueOnce(Object.assign(new Error(), { name: 'NotAllowedError' }));
    const { result } = await recording();
    expect(result.current.state).toEqual({ step: 'idle', problem: 'denied' });
    await act(() => result.current.start());
    act(() => void vi.advanceTimersByTime(200));
    act(() => result.current.stop());
    expect(result.current.state).toEqual({ step: 'idle', problem: 'short' });
  });

  it('lets the microphone go when the screen is left while the browser still asks', async () => {
    let allow: (stream: unknown) => void = () => undefined;
    getUserMedia.mockReturnValueOnce(new Promise((resolve) => (allow = resolve)));
    const { result, unmount } = renderHook(() => useRecorder());
    act(() => void result.current.start());
    expect(result.current.state.step).toBe('asking');
    unmount();
    allow({ getTracks: () => [{ stop: letGo }] });
    await waitFor(() => expect(letGo).toHaveBeenCalled());
  });
});
