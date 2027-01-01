'use client';

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { shapeOf, VOICE_MAX_SECONDS } from '@trip-organizer/shared';
import { takeTurn } from './turn';

/**
 * Records a voice message (docs/plans/in-good-company.md, section 6). One tap
 * starts and one stops; it also stops at the limit, when the app is no longer
 * in front, and when another sound starts. The recording stays on the phone
 * until it is sent, and the microphone is let go the moment it stops.
 */
export interface Recording {
  blob: Blob;
  /** For listening to it before it is sent; revoked by whoever takes the recording. */
  url: string;
  seconds: number;
  peaks: number[];
}

export type RecorderProblem = 'denied' | 'none' | 'short' | 'failed';

export type RecorderState =
  | { step: 'idle'; problem?: RecorderProblem }
  /** The browser asks whether the app may use the microphone. */
  | { step: 'asking' }
  | { step: 'recording'; seconds: number; levels: number[] }
  | { step: 'ready'; recording: Recording };

/** Recorded formats the server reads, the one every phone plays first. */
const TYPES = [
  'audio/mp4;codecs=mp4a.40.2',
  'audio/webm;codecs=opus',
  'audio/mp4',
  'audio/webm',
] as const;
const TICK_MS = 100;
const SHORTEST_SECONDS = 0.8;

const never = () => () => undefined;
const canRecord = () =>
  typeof MediaRecorder !== 'undefined' &&
  Boolean(navigator.mediaDevices?.getUserMedia) &&
  TYPES.some((type) => MediaRecorder.isTypeSupported(type));

/** How loud it is right now, 0 to 1. */
function meterOf(stream: MediaStream): { read: () => number; close: () => void } {
  if (typeof AudioContext === 'undefined') return { read: () => 0, close: () => undefined };
  const ctx = new AudioContext();
  void ctx.resume();
  const analyser = ctx.createAnalyser();
  analyser.fftSize = 2048;
  ctx.createMediaStreamSource(stream).connect(analyser);
  const samples = new Float32Array(analyser.fftSize);
  return {
    read: () => {
      analyser.getFloatTimeDomainData(samples);
      return Math.sqrt(samples.reduce((sum, value) => sum + value * value, 0) / samples.length);
    },
    close: () => void ctx.close(),
  };
}

export function useRecorder() {
  const available = useSyncExternalStore(never, canRecord, () => false);
  const [state, setState] = useState<RecorderState>({ step: 'idle' });
  /** Ends what is running: with the recording, or without keeping it. */
  const end = useRef<((keep: boolean) => void) | null>(null);
  const alive = useRef(true);

  const stop = useCallback(() => end.current?.(true), []);
  const start = async () => {
    if (end.current) return;
    let wanted = true;
    end.current = () => {
      wanted = false;
      end.current = null;
      setState({ step: 'idle' });
    };
    setState({ step: 'asking' });
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
    } catch (err) {
      if (!wanted) return;
      end.current = null;
      const name = (err as { name?: string }).name;
      setState({
        step: 'idle',
        problem:
          name === 'NotAllowedError' || name === 'SecurityError'
            ? 'denied'
            : name === 'NotFoundError'
              ? 'none'
              : 'failed',
      });
      return;
    }
    const letGo = () => stream.getTracks().forEach((track) => track.stop());
    if (!wanted || !alive.current) {
      letGo();
      return;
    }

    const type = TYPES.find((each) => MediaRecorder.isTypeSupported(each));
    let recorder: MediaRecorder;
    try {
      recorder = new MediaRecorder(stream, { mimeType: type, audioBitsPerSecond: 64_000 });
    } catch {
      letGo();
      end.current = null;
      setState({ step: 'idle', problem: 'failed' });
      return;
    }
    const chunks: Blob[] = [];
    const levels: number[] = [];
    const meter = meterOf(stream);
    const startedAt = performance.now();
    const seconds = () => Math.min(VOICE_MAX_SECONDS, (performance.now() - startedAt) / 1000);
    let keep = false;
    let length = 0;

    const giveTurnBack = takeTurn(stop);
    const timer = window.setInterval(() => {
      levels.push(meter.read());
      if (seconds() >= VOICE_MAX_SECONDS) stop();
      else setState({ step: 'recording', seconds: seconds(), levels: levels.slice(-60) });
    }, TICK_MS);
    const hidden = () => document.hidden && stop();
    document.addEventListener('visibilitychange', hidden);

    end.current = (keepIt) => {
      end.current = null;
      keep = keepIt;
      length = seconds();
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', hidden);
      giveTurnBack();
      if (recorder.state !== 'inactive') recorder.stop();
      meter.close();
      letGo();
      if (!keepIt && alive.current) setState({ step: 'idle' });
    };
    recorder.ondataavailable = (event) => {
      if (event.data.size) chunks.push(event.data);
    };
    recorder.onerror = () => {
      end.current?.(false);
      if (alive.current) setState({ step: 'idle', problem: 'failed' });
    };
    recorder.onstop = () => {
      // The phone took the microphone away (a call): what was said until then is kept.
      end.current?.(true);
      if (!keep || !alive.current) return;
      if (length < SHORTEST_SECONDS || !chunks.length) {
        setState({ step: 'idle', problem: length < SHORTEST_SECONDS ? 'short' : 'failed' });
        return;
      }
      const blob = new Blob(chunks, { type: recorder.mimeType || type });
      setState({
        step: 'ready',
        recording: {
          blob,
          url: URL.createObjectURL(blob),
          seconds: length,
          peaks: shapeOf(levels),
        },
      });
    };
    recorder.start(1000);
    setState({ step: 'recording', seconds: 0, levels: [] });
  };

  /** Throws away what is running or ready. */
  const discard = () => {
    if (end.current) end.current(false);
    else {
      if (state.step === 'ready') URL.revokeObjectURL(state.recording.url);
      setState({ step: 'idle' });
    }
  };
  /** Hands the recording over, to be sent. */
  const take = (): Recording | null => {
    if (state.step !== 'ready') return null;
    setState({ step: 'idle' });
    return state.recording;
  };

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      end.current?.(false);
    };
  }, []);

  return { available, state, start, stop, discard, take };
}

export type Recorder = ReturnType<typeof useRecorder>;
