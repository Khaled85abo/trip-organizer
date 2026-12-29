import type { SoundKind, SoundMix } from './layers';

/**
 * The sounds themselves, made on the phone out of noise and tones
 * (docs/plans/in-good-company.md, section 5): no recording, nothing to
 * download. Each kind is a small patch behind its own gain, so that the mix
 * can change while it plays.
 */

/** Seconds a changed mix takes to settle, and a stop to fade away. */
const SETTLE = 2;
const FADE = 0.6;
/** So that all layers together stay clear of the ceiling. */
const MASTER = 0.8;
/** A phone's speaker plays next to nothing below this: deep sounds need something above it. */
const AUDIBLE = 180;

type Patch = (ctx: BaseAudioContext, out: AudioNode, later: Later) => void;
/** Runs something again and again, a random number of seconds apart, until the sound stops. */
type Later = (min: number, max: number, run: (at: number) => void) => void;

const between = (min: number, max: number) => min + Math.random() * (max - min);

/** Loops of noise, their ends blended so that the seam is not heard. */
const loops = new WeakMap<BaseAudioContext, Map<string, AudioBuffer>>();
function noise(ctx: BaseAudioContext, colour: 'white' | 'pink' | 'brown'): AudioBufferSourceNode {
  let own = loops.get(ctx);
  if (!own) loops.set(ctx, (own = new Map()));
  let buffer = own.get(colour);
  if (!buffer) {
    const length = 6 * ctx.sampleRate;
    const seam = Math.floor(ctx.sampleRate / 4);
    const raw = new Float32Array(length + seam);
    let brown = 0;
    const p = [0, 0, 0];
    for (let i = 0; i < raw.length; i++) {
      const white = Math.random() * 2 - 1;
      if (colour === 'white') raw[i] = white * 0.5;
      else if (colour === 'brown') {
        brown = (brown + 0.02 * white) / 1.02;
        raw[i] = brown * 3.5;
      } else {
        // Paul Kellet's economy filter: three poles make white noise pink.
        p[0] = 0.99765 * p[0]! + white * 0.099046;
        p[1] = 0.963 * p[1]! + white * 0.2965164;
        p[2] = 0.57 * p[2]! + white * 1.0526913;
        raw[i] = (p[0] + p[1] + p[2] + white * 0.1848) * 0.11;
      }
    }
    buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      const mix = i < seam ? i / seam : 1;
      data[i] = raw[i]! * mix + (mix < 1 ? raw[length + i]! * (1 - mix) : 0);
    }
    own.set(colour, buffer);
  }
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  source.loop = true;
  source.start(0, Math.random() * 6);
  return source;
}

function filter(ctx: BaseAudioContext, type: BiquadFilterType, frequency: number, q = 0.7) {
  const node = ctx.createBiquadFilter();
  node.type = type;
  node.frequency.value = frequency;
  node.Q.value = q;
  return node;
}
function gain(ctx: BaseAudioContext, value: number) {
  const node = ctx.createGain();
  node.gain.value = value;
  return node;
}
function chain(...nodes: AudioNode[]) {
  nodes.reduce((from, to) => (from.connect(to), to));
}
/** Moves a parameter slowly up and down around where it is. */
function sway(ctx: BaseAudioContext, target: AudioParam, hz: number, depth: number) {
  const slow = ctx.createOscillator();
  slow.frequency.value = hz;
  const reach = gain(ctx, depth);
  slow.connect(reach);
  reach.connect(target);
  slow.start(0);
}

/** One note that glides between pitches: a chirp, a gull's cry, a horn. */
function note(
  ctx: BaseAudioContext,
  out: AudioNode,
  {
    at,
    length,
    from,
    to,
    peak,
    type = 'sine',
    attack = 0.012,
  }: {
    at: number;
    length: number;
    from: number;
    to: number;
    peak: number;
    type?: OscillatorType;
    attack?: number;
  },
) {
  const osc = ctx.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(from, at);
  osc.frequency.exponentialRampToValueAtTime(to, at + length);
  const shape = gain(ctx, 0);
  shape.gain.setValueAtTime(0, at);
  shape.gain.linearRampToValueAtTime(peak, at + attack);
  shape.gain.setValueAtTime(peak, at + Math.max(attack, length * 0.5));
  shape.gain.linearRampToValueAtTime(0, at + length);
  chain(osc, shape, out);
  osc.start(at);
  osc.stop(at + length + 0.02);
}

/** Somewhere to the side and at some distance: every bird has its own tree. */
function somewhere(ctx: BaseAudioContext, out: AudioNode, width = 0.8) {
  const pan = ctx.createStereoPanner();
  pan.pan.value = between(-width, width);
  const far = gain(ctx, between(0.35, 1));
  chain(far, pan, out);
  return far;
}

const patches: Record<SoundKind, Patch> = {
  waves(ctx, out) {
    // Two swells that never quite meet, each a deep roll with foam on top.
    for (const [hz, pan] of [
      [0.11, -0.4],
      [0.077, 0.4],
    ] as const) {
      const side = ctx.createStereoPanner();
      side.pan.value = pan;
      const roll = gain(ctx, 0.7);
      sway(ctx, roll.gain, hz, 0.45);
      chain(
        noise(ctx, 'brown'),
        filter(ctx, 'highpass', AUDIBLE),
        filter(ctx, 'lowpass', 700),
        roll,
        side,
      );
      const foam = gain(ctx, 0.11);
      sway(ctx, foam.gain, hz, 0.1);
      chain(noise(ctx, 'white'), filter(ctx, 'bandpass', 1900, 0.5), foam, side);
      side.connect(out);
    }
  },
  gulls(ctx, out, later) {
    later(7, 18, (at) => {
      const bird = somewhere(ctx, out);
      const throat = filter(ctx, 'bandpass', 1500, 1.2);
      throat.connect(bird);
      const cries = Math.round(between(2, 4));
      for (let i = 0, t = at; i < cries; i++, t += between(0.34, 0.5))
        note(ctx, throat, {
          at: t,
          length: 0.3,
          from: between(1250, 1450),
          to: between(780, 900),
          peak: 0.7,
          type: 'sawtooth',
          attack: 0.05,
        });
    });
  },
  leaves(ctx, out) {
    const rustle = gain(ctx, 0.3);
    sway(ctx, rustle.gain, 0.13, 0.17);
    sway(ctx, rustle.gain, 0.31, 0.08);
    chain(noise(ctx, 'white'), filter(ctx, 'bandpass', 4200, 0.6), rustle, out);
  },
  birds(ctx, out, later) {
    // Three singers, each with a pitch and a phrase of its own.
    for (const pitch of [2400, 3300, 4300]) {
      const own = somewhere(ctx, out);
      const steps = Array.from({ length: 5 }, () => between(0.85, 1.3));
      later(2.5, 9, (at) => {
        const times = Math.round(between(3, 6));
        for (let i = 0, t = at; i < times; i++, t += between(0.1, 0.19)) {
          const from = pitch * steps[i % steps.length]!;
          note(ctx, own, {
            at: t,
            length: between(0.06, 0.12),
            from,
            to: from * between(0.8, 1.25),
            peak: 0.32,
          });
        }
      });
    }
  },
  crickets(ctx, out, later) {
    for (const pitch of [4100, 4550]) {
      const own = somewhere(ctx, out);
      later(0.55, 0.95, (at) => {
        for (let i = 0; i < 3; i++)
          note(ctx, own, {
            at: at + i * 0.045,
            length: 0.03,
            from: pitch,
            to: pitch * 0.99,
            peak: 0.25,
            attack: 0.006,
          });
      });
    }
  },
  town(ctx, out) {
    // Far traffic under a murmur in the range of voices, no word of it.
    const traffic = gain(ctx, 0.8);
    sway(ctx, traffic.gain, 0.05, 0.2);
    chain(
      noise(ctx, 'brown'),
      filter(ctx, 'highpass', AUDIBLE),
      filter(ctx, 'lowpass', 420),
      traffic,
      out,
    );
    for (const [pitch, hz] of [
      [420, 0.23],
      [760, 0.37],
      [1150, 0.29],
    ] as const) {
      const voices = gain(ctx, 0.4);
      sway(ctx, voices.gain, hz, 0.2);
      chain(noise(ctx, 'pink'), filter(ctx, 'bandpass', pitch, 2.2), voices, out);
    }
  },
  rain(ctx, out, later) {
    chain(
      noise(ctx, 'white'),
      filter(ctx, 'highpass', 900),
      filter(ctx, 'lowpass', 7500),
      gain(ctx, 0.3),
      out,
    );
    chain(noise(ctx, 'pink'), filter(ctx, 'lowpass', 700), gain(ctx, 0.25), out);
    // Single drops, close by.
    later(0.06, 0.3, (at) => {
      const pitch = between(1400, 3200);
      note(ctx, somewhere(ctx, out), {
        at,
        length: 0.03,
        from: pitch,
        to: pitch * 0.7,
        peak: 0.05,
        attack: 0.003,
      });
    });
  },
  thunder(ctx, out, later) {
    later(12, 35, (at) => {
      const roll = gain(ctx, 0);
      const source = noise(ctx, 'brown');
      chain(source, filter(ctx, 'lowpass', 380), roll, somewhere(ctx, out, 0.5));
      roll.gain.setValueAtTime(0, at);
      roll.gain.linearRampToValueAtTime(1.6, at + 0.25);
      roll.gain.linearRampToValueAtTime(0.7, at + 1.1);
      roll.gain.linearRampToValueAtTime(1.1, at + 1.6);
      roll.gain.exponentialRampToValueAtTime(0.001, at + 6);
      source.stop(at + 6.1);
    });
  },
  wind(ctx, out) {
    const body = filter(ctx, 'bandpass', 420, 1.1);
    sway(ctx, body.frequency, 0.07, 160);
    sway(ctx, body.frequency, 0.19, 60);
    const gust = gain(ctx, 1.1);
    sway(ctx, gust.gain, 0.09, 0.55);
    chain(noise(ctx, 'pink'), body, gust, out);
  },
  horn(ctx, out, later) {
    later(22, 45, (at) => {
      const far = gain(ctx, 0.6);
      const mist = filter(ctx, 'lowpass', 700);
      chain(far, mist, out);
      for (const pitch of [165, 247])
        note(ctx, far, {
          at,
          length: 2.6,
          from: pitch,
          to: pitch * 0.985,
          peak: 0.3,
          type: 'triangle',
          attack: 0.4,
        });
    });
  },
};

export interface Soundscape {
  /** Changes what is heard, gently. */
  set(mix: SoundMix): void;
  /** Fades away; resolves once nothing is heard any more. */
  stop(): Promise<void>;
}

/** Starts silent and rises; call it while a tap is being handled, or phones keep it quiet. */
export function startSoundscape(ctx: BaseAudioContext, mix: SoundMix): Soundscape {
  const master = gain(ctx, 0);
  // The last guard against a sum of loud moments.
  const limit = ctx.createDynamicsCompressor();
  limit.threshold.value = -12;
  chain(master, limit, ctx.destination);
  master.gain.setValueAtTime(0, ctx.currentTime);
  master.gain.linearRampToValueAtTime(MASTER, ctx.currentTime + SETTLE);

  const timers = new Set<ReturnType<typeof setTimeout>>();
  let stopped = false;
  let levels = mix;
  const laterFor =
    (kind: SoundKind): Later =>
    (min, max, run) => {
      const next = (first: boolean) => {
        const wait = first ? between(0, max / 2) : between(min, max);
        const timer = setTimeout(() => {
          timers.delete(timer);
          if (stopped) return;
          if (levels[kind]) run(ctx.currentTime + 0.05);
          next(false);
        }, wait * 1000);
        timers.add(timer);
      };
      next(true);
    };

  const layers = new Map<SoundKind, GainNode>();
  const set = (wanted: SoundMix) => {
    levels = wanted;
    const now = ctx.currentTime;
    for (const kind of Object.keys(patches) as SoundKind[]) {
      const level = wanted[kind] ?? 0;
      let layer = layers.get(kind);
      if (!layer) {
        if (!level) continue;
        layer = gain(ctx, 0);
        layer.connect(master);
        layers.set(kind, layer);
        patches[kind](ctx, layer, laterFor(kind));
      }
      layer.gain.cancelScheduledValues(now);
      layer.gain.setTargetAtTime(level, now, SETTLE / 3);
    }
  };
  set(mix);

  return {
    set,
    stop: async () => {
      if (stopped) return;
      stopped = true;
      timers.forEach(clearTimeout);
      master.gain.cancelScheduledValues(ctx.currentTime);
      master.gain.setTargetAtTime(0, ctx.currentTime, FADE / 3);
      await new Promise((done) => setTimeout(done, FADE * 1000));
      master.disconnect();
    },
  };
}
