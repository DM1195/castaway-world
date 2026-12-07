// Ambient sound for the island, made in code with Web Audio (no audio files): waves (louder by the shore), wind
// (stronger on high ground), crickets at night and the fire's crackle once it is lit, all quieter indoors. Plays through the shared audio context from feel.ts, so the one mute button covers it. Quiet by
// design: it sits under everything else.
import { heightAt, inland, PLACES, type Vec2 } from "../../../engine/island";
import { audioContext, isMuted } from "../feel";

export type Levels = { fire: number; sea: number; wind: number; crickets: number };
type Ambient = { set: (levels: Levels) => void; stop: () => void };

// How loud each loop is where you stand (0 to 1, the sea and wind as multiples of their base).
export function placeLevels({ x, z, atHome, inside, lit, night }: { x: number; z: number; atHome: boolean; inside: boolean; lit: boolean; night: boolean }): Levels {
  if (!atHome) return { fire: 0, sea: 1, wind: 1, crickets: 0 };
  const near = (a: Vec2) => Math.hypot(x - a[0], z - a[1]);
  const t = inland(x, z);
  const sea = Math.min(1, Math.max(0.25, 1 - t * 2));
  const wind = 1 + 3 * Math.min(1, Math.max(0, (heightAt(x, z) - 6) / 10));
  const crickets = night ? (t > 0.1 ? 1 : 0.4) : 0;
  const fire = lit ? Math.max(0, 1 - near(PLACES.fire) / 14) : 0;
  return inside ? { fire: 0, sea: sea * 0.3, wind: wind * 0.3, crickets: crickets * 0.3 } : { fire, sea, wind, crickets };
}

function noise(ctx: AudioContext): AudioBuffer {
  const buf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return buf;
}

function loop(ctx: AudioContext, buf: AudioBuffer, filter: BiquadFilterNode, out: AudioNode): AudioBufferSourceNode {
  const src = ctx.createBufferSource();
  src.buffer = buf;
  src.loop = true;
  src.connect(filter).connect(out);
  src.start();
  return src;
}

// Starts once the audio context exists (after the first tap). Returns null until then.
export function startAmbient(): Ambient | null {
  const ctx = audioContext();
  if (!ctx) return null;
  const buf = noise(ctx);
  const master = ctx.createGain();
  master.gain.value = isMuted() ? 0 : 1;
  master.connect(ctx.destination);

  // Waves: low rumble that swells and falls every 11 seconds or so.
  const waveFilter = new BiquadFilterNode(ctx, { type: "lowpass", frequency: 500 });
  const waveGain = ctx.createGain();
  waveGain.gain.value = 0.05;
  const swell = new OscillatorNode(ctx, { frequency: 0.09 });
  const swellDepth = new GainNode(ctx, { gain: 0.035 });
  swell.connect(swellDepth).connect(waveGain.gain);
  swell.start();
  const waves = loop(ctx, buf, waveFilter, waveGain);
  waveGain.connect(master);

  // Wind: a soft band of noise.
  const windFilter = new BiquadFilterNode(ctx, { type: "bandpass", frequency: 380, Q: 0.6 });
  const windGain = new GainNode(ctx, { gain: 0.012 });
  const wind = loop(ctx, buf, windFilter, windGain);
  windGain.connect(master);

  // Fire: crackles scheduled at random, louder the closer you stand.
  const fireFilter = new BiquadFilterNode(ctx, { type: "bandpass", frequency: 2200, Q: 1.2 });
  const fireGain = new GainNode(ctx, { gain: 0 });
  const fire = loop(ctx, buf, fireFilter, fireGain);
  fireGain.connect(master);
  let levels: Levels = { fire: 0, sea: 1, wind: 1, crickets: 0 };
  const tick = setInterval(() => {
    master.gain.setTargetAtTime(isMuted() ? 0 : 1, ctx.currentTime, 0.1);
    waveGain.gain.setTargetAtTime(0.05 * levels.sea, ctx.currentTime, 0.8);
    swellDepth.gain.setTargetAtTime(0.035 * levels.sea, ctx.currentTime, 0.8);
    windGain.gain.setTargetAtTime(0.012 * levels.wind, ctx.currentTime, 0.8);
    if (levels.fire > 0 && Math.random() < 0.45) {
      const t = ctx.currentTime;
      fireGain.gain.cancelScheduledValues(t);
      fireGain.gain.setValueAtTime(0.0001, t);
      fireGain.gain.exponentialRampToValueAtTime(0.06 * levels.fire, t + 0.005);
      fireGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.05 + Math.random() * 0.06);
    }
    // Crickets: a chirp of three quick high pulses, now and then.
    if (levels.crickets > 0 && Math.random() < 0.12) {
      const t = ctx.currentTime;
      const osc = new OscillatorNode(ctx, { type: "sine", frequency: 4400 });
      const chirp = new GainNode(ctx, { gain: 0.0001 });
      osc.connect(chirp).connect(master);
      for (let i = 0; i < 3; i++) {
        const at = t + i * 0.04;
        chirp.gain.setValueAtTime(0.0001, at);
        chirp.gain.exponentialRampToValueAtTime(0.012 * levels.crickets, at + 0.005);
        chirp.gain.exponentialRampToValueAtTime(0.0001, at + 0.025);
      }
      osc.onended = () => chirp.disconnect();
      osc.start(t);
      osc.stop(t + 0.16);
    }
  }, 110);

  const clamp = (v: number, top: number) => Math.max(0, Math.min(top, v));
  return {
    set(next) {
      levels = { fire: clamp(next.fire, 1), sea: clamp(next.sea, 1), wind: clamp(next.wind, 4), crickets: clamp(next.crickets, 1) };
    },
    stop() {
      clearInterval(tick);
      for (const s of [waves, wind, fire, swell]) s.stop();
      master.disconnect();
    },
  };
}

// Six short sounds for the things your hands do (actions.ts), and a click for buttons, made the same way: a burst of filtered noise or a
// falling tone, under a quick envelope. Nothing plays while muted or before the first tap.
export type Sound = "dig" | "chop" | "knock" | "strike" | "splash" | "page" | "click";
const SOUNDS: Record<Sound, { type: BiquadFilterType; freq: number; q: number; seconds: number; gain: number; tone?: [number, number] }> = {
  dig: { type: "lowpass", freq: 700, q: 0.7, seconds: 0.18, gain: 0.25 },
  chop: { type: "bandpass", freq: 900, q: 1.5, seconds: 0.09, gain: 0.35, tone: [220, 120] },
  knock: { type: "bandpass", freq: 1400, q: 3, seconds: 0.06, gain: 0.3, tone: [520, 380] },
  strike: { type: "highpass", freq: 3500, q: 0.8, seconds: 0.05, gain: 0.3 },
  splash: { type: "bandpass", freq: 1200, q: 0.5, seconds: 0.45, gain: 0.2 },
  page: { type: "highpass", freq: 2500, q: 0.5, seconds: 0.25, gain: 0.08 },
  click: { type: "bandpass", freq: 2000, q: 2, seconds: 0.03, gain: 0.05, tone: [1800, 1200] },
};
export function playSound(name: Sound): void {
  const ctx = audioContext();
  if (!ctx || isMuted()) return;
  const s = SOUNDS[name];
  const t = ctx.currentTime;
  const out = new GainNode(ctx, { gain: 0.0001 });
  out.connect(ctx.destination);
  out.gain.exponentialRampToValueAtTime(s.gain, t + 0.008);
  out.gain.exponentialRampToValueAtTime(0.0001, t + s.seconds);
  const src = new AudioBufferSourceNode(ctx, { buffer: noise(ctx) });
  src.connect(new BiquadFilterNode(ctx, { type: s.type, frequency: s.freq, Q: s.q })).connect(out);
  src.start(t);
  src.stop(t + s.seconds + 0.05);
  if (s.tone) {
    const osc = new OscillatorNode(ctx, { type: "triangle", frequency: s.tone[0] });
    osc.frequency.exponentialRampToValueAtTime(s.tone[1], t + s.seconds);
    osc.connect(out);
    osc.start(t);
    osc.stop(t + s.seconds + 0.05);
  }
  src.onended = () => out.disconnect();
}
